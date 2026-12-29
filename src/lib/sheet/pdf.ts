/* Spreadsheet → PDF: builds a styled print table (browser-rendered so Urdu
   values keep perfect shaping), then captures it PAGE BY PAGE through a
   clip window — no giant canvas (browsers clamp them, which used to
   truncate long sheets), and every cut lands on a row boundary. */
import type { SheetData, Workbook } from "../types";
import { cellKey, parseCellKey, colName, colWidth, formatNumber } from "./util";
import { safeFileName, download } from "../utils";
import { ensureFontsReady } from "../paginate";

const A4 = { w: 794, h: 1123 };
const CAPTURE_SCALE = 3; // ≈288 DPI

export async function exportSheetsPdf(wb: Workbook, name: string, opts?: { landscape?: boolean; activeOnly?: boolean; onProgress?: (p: number, label: string) => void; display?: (sheet: SheetData, r: number, c: number) => string }): Promise<void> {
  const sheets = opts?.activeOnly ? [wb.sheets[wb.active]] : wb.sheets;
  const landscape = opts?.landscape ?? false;
  const page = landscape ? { w: A4.h, h: A4.w } : { ...A4 };

  const stage = document.createElement("div");
  stage.style.cssText = "position:fixed;left:-10000px;top:0;z-index:-1;background:#fff";
  document.body.appendChild(stage);

  const jsPDF = (await import("jspdf")).default;
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: landscape ? "landscape" : "portrait", compress: true });
  const pageWpt = pdf.internal.pageSize.getWidth();
  const pageHpt = pdf.internal.pageSize.getHeight();
  const ptPerPx = pageWpt / page.w;              // px → pt
  const marginPt = 40;                           // printable margin in pt
  const marginPx = marginPt / ptPerPx;           // same margin in DOM px
  const contentH = page.h - marginPx * 2;        // printable height in DOM px
  let firstPage = true;

  for (let si = 0; si < sheets.length; si++) {
    const sheet = sheets[si];
    opts?.onProgress?.(5 + Math.round((si / sheets.length) * 80), `Rendering “${sheet.name}”`);
    const bounds = usedBounds(sheet);
    if (!bounds) continue;
    const { maxR, maxC } = bounds;

    // total width → scale fonts so the sheet fits the printable width
    let totalW = 0;
    for (let c = 0; c <= maxC; c++) totalW += colWidth(sheet, c);
    const availW = page.w - marginPx * 2;
    const scale = Math.min(1, availW / totalW);
    const fontSize = Math.max(8, Math.min(12.5, 12.5 * scale));

    // collect fonts used by cell styles so Urdu renders before capture
    const fams = new Set<string>();
    for (const st of sheet.styles) if (st?.fontFamily) fams.add(st.fontFamily.replace(/['"]/g, "").split(",")[0].trim());
    await ensureFontsReady(Array.from(fams));

    const table = document.createElement("div");
    const tableW = Math.min(Math.max(totalW * scale, 200), availW);
    table.style.cssText = `position:relative;width:${tableW}px;background:#fff;font-family:'Inter Variable',sans-serif;font-size:${fontSize}px;color:#1a1a1a;`;
    table.innerHTML = `<div style="font-weight:700;font-size:${fontSize * 1.5}px;margin-bottom:8px;">${escapeHtml(sheet.name)}</div>`;

    const tbl = document.createElement("table");
    tbl.style.cssText = "border-collapse:collapse;width:100%;table-layout:fixed;";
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
          `<td style="border:1px solid #d7e2da;padding:2px 5px;${st?.b ? "font-weight:700;" : ""}${st?.i ? "font-style:italic;" : ""}${st?.u ? "text-decoration:underline;" : ""}${st?.s ? "text-decoration:line-through;" : ""}${st?.color ? `color:${st.color};` : ""}${st?.bg ? `background:${st.bg};` : ""}${st?.fontFamily ? `font-family:${st.fontFamily};` : ""}text-align:${st?.align ?? (typeof raw === "number" ? "right" : "left")};${st?.wrap ? "white-space:pre-wrap;" : "white-space:nowrap;overflow:hidden;"}">${escapeHtml(disp)}</td>`,
        );
      }
      tr.innerHTML = rowCells.join("");
      tbl.appendChild(tr);
    }
    table.appendChild(tbl);
    stage.appendChild(table);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    // ── measure rows and compute row-safe page cuts (relative to table top)
    const tableRect = table.getBoundingClientRect();
    const rel = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { top: r.top - tableRect.top, bottom: r.bottom - tableRect.top };
    };
    const rows = Array.from(tbl.rows);
    const totalH = table.offsetHeight;
    const cuts: number[] = [0];
    let target = contentH;
    for (const tr of rows) {
      const { top, bottom } = rel(tr);
      if (bottom <= target) continue;
      if (bottom - top > contentH) {
        // giant row: cut it at exact page heights (rare)
        while (bottom > target) { cuts.push(target); target += contentH; }
      } else {
        cuts.push(top - 2); // start next page at this row
        target = top - 2 + contentH;
      }
    }
    if (cuts[cuts.length - 1] < totalH - 2) cuts.push(totalH);

    const { default: html2canvas } = await import("html2canvas-pro");
    const slices = cuts.length - 1;
    const footH = 20; // px strip in the bottom margin for the footer label
    for (let p = 0; p < slices; p++) {
      const y = cuts[p];
      // window = printable content area + a footer strip inside the bottom margin
      const win = document.createElement("div");
      win.style.cssText = `position:relative;width:${availW}px;height:${contentH + footH}px;overflow:hidden;background:#ffffff;`;
      const tableClip = document.createElement("div");
      tableClip.style.cssText = `position:absolute;top:0;left:0;width:${availW}px;height:${contentH}px;overflow:hidden;`;
      table.style.top = `${-y}px`;
      tableClip.appendChild(table);
      win.appendChild(tableClip);
      const foot = document.createElement("div");
      foot.textContent = `${sheet.name} — Page ${p + 1}/${slices}`;
      foot.style.cssText = `position:absolute;bottom:0;left:0;right:0;height:${footH}px;display:flex;align-items:center;justify-content:center;font-family:'Inter Variable','Noto Naskh Arabic',sans-serif;font-size:10px;color:#787878;white-space:nowrap;background:#ffffff;`;
      win.appendChild(foot);
      stage.appendChild(win);

      const canvas = await html2canvas(win, { scale: CAPTURE_SCALE, backgroundColor: "#ffffff", logging: false });
      if (!firstPage) pdf.addPage("a4", landscape ? "landscape" : "portrait");
      firstPage = false;
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", marginPt, marginPt, tableW * ptPerPx, (contentH + footH) * ptPerPx, undefined, "FAST");
      canvas.width = 0; canvas.height = 0;
      win.remove();
      // put the table back at stage level for the next slice
      table.style.top = "0px";
      stage.appendChild(table);
      await new Promise((r) => setTimeout(r, 0));
    }
    table.remove();
  }

  opts?.onProgress?.(92, "Finalizing PDF");
  const blob = pdf.output("blob");
  stage.remove();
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
