/* Spreadsheet → PDF: builds a styled print table (browser-rendered so Urdu
   values keep perfect shaping), then slices it into A4 pages. */
import type { SheetData, Workbook } from "../types";
import { cellKey, parseCellKey, colName, colWidth, rowHeight, formatNumber, DEFAULT_COL_W } from "./util";
import { safeFileName, download } from "../utils";

const A4 = { w: 794, h: 1123 };

export async function exportSheetsPdf(wb: Workbook, name: string, opts?: { landscape?: boolean; activeOnly?: boolean; onProgress?: (p: number, label: string) => void; display?: (sheet: SheetData, r: number, c: number) => string }): Promise<void> {
  const sheets = opts?.activeOnly ? [wb.sheets[wb.active]] : wb.sheets;
  const landscape = opts?.landscape ?? false;
  const page = landscape ? { w: A4.h, h: A4.w } : { ...A4 };
  const margin = 40;

  const holder = document.createElement("div");
  holder.style.cssText = "position:fixed;left:-9999px;top:0;z-index:-1;background:#fff";
  document.body.appendChild(holder);

  const jsPDF = (await import("jspdf")).default;
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: landscape ? "landscape" : "portrait", compress: true });
  const pageWpt = landscape ? 841.89 : 595.28;
  const pageHpt = landscape ? 595.28 : 841.89;
  let firstPage = true;

  for (let si = 0; si < sheets.length; si++) {
    const sheet = sheets[si];
    opts?.onProgress?.(5 + Math.round((si / sheets.length) * 70), `Rendering “${sheet.name}”`);
    const bounds = usedBounds(sheet);
    if (!bounds) continue;
    const { maxR, maxC } = bounds;

    // total width → scale to fit page content width
    let totalW = 0;
    for (let c = 0; c <= maxC; c++) totalW += colWidth(sheet, c);
    const availW = page.w - margin * 2;
    const scale = Math.min(1, availW / totalW);
    const fontSize = Math.max(8, Math.min(12.5, 12.5 * scale));
    const rowH = Math.max(16, rowHeight(sheet, 1) * scale);
    const headerH = rowH;

    const table = document.createElement("div");
    table.style.cssText = `width:${Math.min(totalW, availW)}px;background:#fff;font-family:'Inter Variable',sans-serif;font-size:${fontSize}px;color:#1a1a1a;`;
    table.innerHTML = `<div style="font-weight:700;font-size:${fontSize * 1.5}px;margin-bottom:8px;">${escapeHtml(sheet.name)}</div>`;

    const tbl = document.createElement("table");
    tbl.style.cssText = "border-collapse:collapse;width:100%;table-layout:fixed;";
    // header row (column letters) — like Excel print output
    const thead = document.createElement("tr");
    thead.innerHTML = `<td style="border:1px solid #c3cfc6;background:#eef3ef;text-align:center;font-weight:600;padding:2px 4px;width:34px;"></td>` +
      Array.from({ length: maxC + 1 }, (_, c) => `<td style="border:1px solid #c3cfc6;background:#eef3ef;text-align:center;font-weight:600;padding:2px 4px;overflow:hidden;">${colName(c)}</td>`).join("");
    tbl.appendChild(thead);

    for (let r = 0; r <= maxR; r++) {
      const tr = document.createElement("tr");
      const rowCells: string[] = [`<td style="border:1px solid #c3cfc6;background:#eef3ef;text-align:center;font-weight:600;padding:2px 4px;">${r + 1}</td>`];
      for (let c = 0; c <= maxC; c++) {
        const cell = sheet.cells[cellKey(r, c)];
        const st = cell?.s !== undefined ? sheet.styles[cell.s] : undefined;
        const raw = cell?.v;
        let disp = "";
        if (opts?.display) disp = opts.display(sheet, r, c);
        else if (typeof raw === "number") disp = formatNumber(raw, st?.numFmt);
        else if (typeof raw === "string") disp = raw.startsWith("=") ? "" : raw;
        rowCells.push(
          `<td style="border:1px solid #d7e2da;padding:2px 5px;${st?.b ? "font-weight:700;" : ""}${st?.i ? "font-style:italic;" : ""}${st?.color ? `color:${st.color};` : ""}${st?.bg ? `background:${st.bg};` : ""}text-align:${st?.align ?? (typeof raw === "number" ? "right" : "left")};${st?.wrap ? "white-space:pre-wrap;" : "white-space:nowrap;overflow:hidden;"}">${escapeHtml(disp)}</td>`,
        );
      }
      tr.innerHTML = rowCells.join("");
      tbl.appendChild(tr);
    }
    table.appendChild(tbl);
    holder.appendChild(table);
    try { await (document as Document & { fonts?: FontFaceSet }).fonts?.ready; } catch { /* ignore */ }

    const { default: html2canvas } = await import("html2canvas-pro");
    const canvas = await html2canvas(table, { scale: 2, backgroundColor: "#ffffff", logging: false });

    // slice vertically
    const pxPerPt = page.w / pageWpt;
    const contentH = page.h - margin * 2;
    const pageHpx = contentH * pxPerPt * pxPerPt / pxPerPt; // = contentH * (px per pt scale)
    const pageHPx = contentH * (page.w / pageWpt);
    const totalPx = canvas.height;
    const slices = Math.ceil(totalPx / pageHPx);
    for (let p = 0; p < slices; p++) {
      const y = p * pageHPx;
      const h = Math.min(pageHPx, totalPx - y);
      const c = document.createElement("canvas");
      c.width = canvas.width;
      c.height = h;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      if (!firstPage || p > 0) pdf.addPage();
      firstPage = false;
      const drawW = Math.min(pageWpt - margin, (canvas.width / 2) / (page.w / pageWpt));
      pdf.addImage(c.toDataURL("image/jpeg", 0.94), "JPEG", margin, margin, drawW, (h / 2) / (page.w / pageWpt), undefined, "FAST");
      // footer page label
      pdf.setFontSize(9);
      pdf.setTextColor(120);
      pdf.text(`${sheet.name} — Page ${p + 1}/${slices}`, pageWpt / 2, pageHpt - 14, { align: "center" });
      void pageHpx;
    }
    holder.removeChild(table);
    void headerH;
    void rowH;
    void fontSize;
    void scale;
  }

  opts?.onProgress?.(90, "Finalizing PDF");
  const blob = pdf.output("blob");
  holder.remove();
  download(blob, `${safeFileName(name)}.pdf`);
  opts?.onProgress?.(100, "Done");
}

/** Print view for window.print() */
export function printSheet(sheet: SheetData, display: (r: number, c: number) => string) {
  const prev = document.getElementById("print-root");
  if (prev) prev.remove();
  const bounds = usedBounds(sheet);
  const root = document.createElement("div");
  root.id = "print-root";
  if (!bounds) {
    root.innerHTML = "<p style='color:#888;padding:20px'>(empty sheet)</p>";
    document.body.appendChild(root);
    window.print();
    setTimeout(() => root.remove(), 1000);
    return;
  }
  const { maxR, maxC } = bounds;
  let totalW = 0;
  for (let c = 0; c <= maxC; c++) totalW += colWidth(sheet, c);
  const scale = Math.min(1, 720 / totalW);
  const style = document.createElement("style");
  style.textContent = "@page { size: A4 portrait; margin: 12mm; }";
  root.appendChild(style);
  const wrap = document.createElement("div");
  wrap.style.cssText = `font-family:'Inter Variable',sans-serif;color:#111;font-size:${11 * scale}px;`;
  wrap.innerHTML = `<div style="font-weight:700;font-size:${15 * scale}px;margin-bottom:6px">${escapeHtml(sheet.name)}</div>`;
  const tbl = document.createElement("table");
  tbl.style.cssText = "border-collapse:collapse;width:100%;table-layout:fixed;";
  const thead = document.createElement("tr");
  thead.innerHTML = Array.from({ length: maxC + 1 }, (_, c) => `<td style="border:1px solid #c3cfc6;background:#eef3ef;text-align:center;font-weight:600;padding:2px 4px;">${colName(c)}</td>`).join("");
  tbl.appendChild(thead);
  for (let r = 0; r <= maxR; r++) {
    const tr = document.createElement("tr");
    let html = "";
    for (let c = 0; c <= maxC; c++) {
      const cell = sheet.cells[cellKey(r, c)];
      const st = cell?.s !== undefined ? sheet.styles[cell.s] : undefined;
      const v = display(r, c);
      html += `<td style="border:1px solid #d7e2da;padding:2px 5px;${st?.b ? "font-weight:700;" : ""}${st?.color ? `color:${st.color};` : ""}${st?.bg ? `background:${st.bg};` : ""}text-align:${st?.align ?? "left"};">${escapeHtml(v)}</td>`;
    }
    tr.innerHTML = html;
    tbl.appendChild(tr);
  }
  wrap.appendChild(tbl);
  root.appendChild(wrap);
  document.body.appendChild(root);
  window.print();
  setTimeout(() => root.remove(), 1200);
}

function usedBounds(sheet: SheetData): { maxR: number; maxC: number } | null {
  let maxR = -1, maxC = -1;
  for (const key of Object.keys(sheet.cells)) {
    const p = parseCellKey(key);
    if (!p) continue;
    const v = sheet.cells[key]?.v;
    if (v !== null && v !== undefined && v !== "") {
      maxR = Math.max(maxR, p.r);
      maxC = Math.max(maxC, p.c);
    }
  }
  if (maxR < 0 || maxC < 0) return null;
  return { maxR, maxC };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

void DEFAULT_COL_W;
