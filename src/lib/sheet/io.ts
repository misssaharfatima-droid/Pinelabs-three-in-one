/* XLSX / CSV import & export built on ExcelJS (styles, merges, formulas). */
import type { Cell, CellStyle, SheetData, Workbook } from "../types";
import { emptySheet } from "../store";
import { cellKey, colName, colIndex, parseCellKey, parseRange } from "./util";
import { uid } from "../db";

/* ── color helpers ── */
function argbOf(hex: string): string {
  const h = hex.replace("#", "").toUpperCase();
  return `FF${h.length === 3 ? h.split("").map((c) => c + c).join("") : h}`;
}
function hexOf(argb: string | undefined): string | undefined {
  if (!argb) return undefined;
  const h = argb.replace("FF", "").replace(/^#/, "").toUpperCase();
  return h.length === 6 ? `#${h}` : undefined;
}
function borderOf(css?: string): { style: "thin" | "medium" | "thick" | "dashed"; color: { argb: string } } | undefined {
  if (!css) return undefined;
  const colorMatch = css.match(/(#[0-9a-fA-F]{3,6})/);
  const color = colorMatch ? argbOf(colorMatch[1]) : "FF8AA39A";
  if (css.includes("dashed") || css.includes("dotted")) return { style: "dashed", color: { argb: color } };
  if (css.includes("medium") || css.includes("thick") || /2px|3px/.test(css)) return { style: "medium", color: { argb: color } };
  return { style: "thin", color: { argb: color } };
}
function cssBorderOf(edge: { style?: string; color?: { argb?: string } } | undefined): string | undefined {
  if (!edge || !edge.style) return undefined;
  const color = hexOf(edge.color?.argb) ?? "#8AA39A";
  const px = edge.style === "medium" || edge.style === "thick" ? "2px" : edge.style === "dashed" || edge.style === "dotted" ? "1px dashed" : "1px";
  return `${px === "1px dashed" ? "1px dashed" : `${px} solid`} ${color}`;
}

/* ── style mapping ── */
function toExcelStyle(sheet: SheetData, cell: Cell) {
  const st = cell.s !== undefined ? sheet.styles[cell.s] : undefined;
  if (!st) return {};
  const out: Record<string, unknown> = {};
  if (st.b || st.i || st.u || st.s || st.color || st.fontSize || st.fontFamily) {
    const font: Record<string, unknown> = { name: st.fontFamily ?? "Inter", size: st.fontSize ? st.fontSize * 0.75 : 11 };
    if (st.b) font.bold = true;
    if (st.i) font.italic = true;
    if (st.u) font.underline = { style: "single" };
    if (st.s) font.strike = true;
    if (st.color) font.color = { argb: argbOf(st.color) };
    out.font = font;
  }
  if (st.bg) out.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argbOf(st.bg) } };
  if (st.align || st.valign || st.wrap) {
    const alignment: Record<string, unknown> = {};
    if (st.align && st.align !== "justify") alignment.horizontal = st.align;
    if (st.valign) alignment.vertical = st.valign;
    if (st.wrap) alignment.wrapText = true;
    out.alignment = alignment;
  }
  const b = st.border;
  if (b) {
    out.border = {
      top: borderOf(b.t), left: borderOf(b.l), bottom: borderOf(b.b), right: borderOf(b.r),
    };
  }
  if (st.numFmt && st.numFmt !== "General") out.numFmt = st.numFmt;
  return out;
}

function fromExcelStyle(cell: { font?: Record<string, unknown>; fill?: { fgColor?: { argb?: string } }; alignment?: Record<string, unknown>; border?: Record<string, { style?: string; color?: { argb?: string } }> | undefined; numFmt?: string }, styleTable: CellStyle[]): number {
  const st: CellStyle = {};
  const f = cell.font;
  if (f) {
    if (f.bold) st.b = true;
    if (f.italic) st.i = true;
    if (f.strike) st.s = true;
    if (f.underline) st.u = true;
    const col = (f.color as { argb?: string } | undefined)?.argb;
    if (col) st.color = hexOf(col);
    if (typeof f.size === "number") st.fontSize = Math.round(f.size * (4 / 3));
    if (typeof f.name === "string") st.fontFamily = f.name;
  }
  const fill = cell.fill;
  if (fill && (fill as { pattern?: string }).pattern === "solid" && fill.fgColor?.argb) {
    const bg = hexOf(fill.fgColor.argb);
    if (bg && bg.toUpperCase() !== "#FFFFFF") st.bg = bg;
  }
  const al = cell.alignment;
  if (al) {
    if (al.horizontal && al.horizontal !== "general") st.align = al.horizontal as CellStyle["align"];
    if (al.vertical) st.valign = al.vertical as CellStyle["valign"];
    if (al.wrapText) st.wrap = true;
  }
  const bd = cell.border;
  if (bd) {
    st.border = {
      t: cssBorderOf(bd.top), r: cssBorderOf(bd.right), b: cssBorderOf(bd.bottom), l: cssBorderOf(bd.left),
    };
    if (!st.border.t && !st.border.r && !st.border.b && !st.border.l) st.border = undefined;
  }
  if (cell.numFmt && cell.numFmt !== "General") st.numFmt = cell.numFmt;
  if (Object.keys(st).length === 0) return -1;
  const key = JSON.stringify(st);
  const idx = styleTable.findIndex((s) => JSON.stringify(s) === key);
  if (idx >= 0) return idx;
  styleTable.push(st);
  return styleTable.length - 1;
}

/* ── export ── */
export async function exportXlsx(wb: Workbook, name: string) {
  const ExcelJS = (await import("exceljs")).default;
  const book = new ExcelJS.Workbook();
  book.creator = "Pinelabs Office Suite";
  book.created = new Date();
  for (const sheet of wb.sheets) {
    const ws = book.addWorksheet(sheet.name.slice(0, 31), {
      views: sheet.frozen.r || sheet.frozen.c
        ? [{ state: "frozen", xSplit: sheet.frozen.c, ySplit: sheet.frozen.r, topLeftCell: `A${sheet.frozen.r + 1}` }]
        : [{ state: "frozen", xSplit: 0, ySplit: 0 }],
    });
    // column widths
    for (let c = 0; c < sheet.cols; c++) {
      const w = sheet.colW[c];
      if (w) ws.getColumn(c + 1).width = Math.max(3, Math.round(((w - 5) / 7) * 10) / 10);
    }
    // row heights
    for (const [r, h] of Object.entries(sheet.rowH)) {
      ws.getRow(Number(r) + 1).height = Math.round((h * 3) / 4);
    }
    // cells — find bounds
    let maxR = 0, maxC = 0;
    for (const key of Object.keys(sheet.cells)) {
      const p = parseCellKey(key);
      if (p) { maxR = Math.max(maxR, p.r); maxC = Math.max(maxC, p.c); }
    }
    for (let r = 0; r <= maxR; r++) {
      for (let c = 0; c <= maxC; c++) {
        const cell = sheet.cells[cellKey(r, c)];
        if (!cell) continue;
        const ec = ws.getCell(r + 1, c + 1);
        const raw = cell.v;
        if (typeof raw === "string" && raw.startsWith("=")) {
          ec.value = { formula: raw.slice(1) };
        } else if (raw !== null && raw !== undefined) {
          ec.value = raw as string | number;
        }
        Object.assign(ec, toExcelStyle(sheet, cell));
        if (cell.s !== undefined && sheet.styles[cell.s]?.align === "justify") {
          ec.alignment = { ...(ec.alignment as object), horizontal: "distributed" };
        }
      }
    }
    for (const m of sheet.merges) ws.mergeCells(m);
  }
  const buf = await book.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const { download, safeFileName } = await import("../utils");
  download(blob, `${safeFileName(name)}.xlsx`);
}

/* ── import ── */
export async function importWorkbook(file: File): Promise<Workbook> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".csv")) {
    const text = await file.text();
    return csvToWorkbook(text, file.name.replace(/\.csv$/i, ""));
  }
  const ExcelJS = (await import("exceljs")).default;
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const wb: Workbook = { sheets: [], active: 0 };
  book.eachSheet((ws) => {
    const sheet = emptySheet((ws.name || "Sheet").slice(0, 31));
    let maxR = 0, maxC = 0;
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        maxR = Math.max(maxR, rowNumber - 1);
        maxC = Math.max(maxC, colNumber - 1);
        const key = cellKey(rowNumber - 1, colNumber - 1);
        let raw: string | number | null = null;
        const v: unknown = cell.value;
        if (v !== null && v !== undefined) {
          if (typeof v === "number" || typeof v === "string") raw = v;
          else if (v instanceof Date) raw = v.toISOString().slice(0, 10);
          else if (typeof v === "object" && "formula" in (v as Record<string, unknown>)) {
            const f = (v as { formula?: string; result?: unknown }).formula;
            if (f) raw = `=${f}`;
            const res = (v as { result?: unknown }).result;
            if (!f && res !== null && res !== undefined && (typeof res === "number" || typeof res === "string")) raw = res as string | number;
          } else if (typeof v === "object" && "richText" in (v as Record<string, unknown>)) {
            const rt = (v as { richText: Array<{ text: string }> }).richText;
            raw = rt.map((t) => t.text).join("");
          } else if (typeof v === "object" && "text" in (v as Record<string, unknown>)) {
            raw = String((v as { text: unknown }).text ?? "");
          } else if (typeof v === "object" && "error" in (v as Record<string, unknown>)) {
            raw = String((v as { error: unknown }).error);
          } else if (typeof v === "boolean") {
            raw = v ? "TRUE" : "FALSE";
          }
        }
        if (raw !== null) {
          const sid = fromExcelStyle(cell as unknown as Parameters<typeof fromExcelStyle>[0], sheet.styles);
          sheet.cells[key] = { v: raw, ...(sid >= 0 ? { s: sid } : {}) };
        }
      });
    });
    sheet.rows = Math.max(100, maxR + 20);
    sheet.cols = Math.max(26, maxC + 4);
    // widths
    const columns = ws.columns;
    if (columns) {
      columns.forEach((col, i) => {
        const w = (col as unknown as { width?: number }).width;
        if (w) sheet.colW[i] = Math.round(w * 7 + 5);
      });
    }
    // heights
    ws.eachRow({ includeEmpty: true }, (row, num) => {
      const h = (row as unknown as { height?: number }).height;
      if (h) sheet.rowH[num - 1] = Math.round(h * (4 / 3));
    });
    // merges
    try {
      const model = (ws as unknown as { model?: { merges?: Record<string, { range?: { top?: number; left?: number; bottom?: number; right?: number } } | string> } }).model;
      const merges = model?.merges;
      if (merges && typeof merges === "object") {
        for (const m of Object.values(merges)) {
          if (typeof m === "string") { sheet.merges.push(m); continue; }
          const rg = (m as { range?: { top?: number; left?: number; bottom?: number; right?: number } }).range;
          if (rg && rg.top !== undefined && rg.left !== undefined && rg.bottom !== undefined && rg.right !== undefined) {
            sheet.merges.push(`${cellKey(rg.top - 1, rg.left - 1)}:${cellKey(rg.bottom - 1, rg.right - 1)}`);
          } else if (m && typeof m === "object" && "master" in (m as object)) {
            sheet.merges.push(String((m as { master: string }).master));
          }
        }
      }
    } catch { /* merges unavailable */ }
    // freeze
    const views = (ws as unknown as { views?: Array<{ state?: string; xSplit?: number; ySplit?: number }> }).views;
    if (views?.[0]?.state === "frozen") {
      sheet.frozen = { r: views[0].ySplit ?? 0, c: views[0].xSplit ?? 0 };
    }
    wb.sheets.push(sheet);
  });
  if (wb.sheets.length === 0) wb.sheets.push(emptySheet("Sheet1"));
  return wb;
}

/* ── CSV ── */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i++; continue;
      }
      field += ch; i++; continue;
    }
    if (ch === '"') { inQuotes = true; i++; continue; }
    if (ch === ",") { row.push(field); field = ""; i++; continue; }
    if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
      i++; continue;
    }
    field += ch; i++;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

export function csvToWorkbook(text: string, name = "CSV"): Workbook {
  const rows = parseCsv(text);
  const sheet = emptySheet(name.slice(0, 28) || "Sheet1");
  let maxC = 0;
  rows.forEach((r, ri) => {
    r.forEach((val, ci) => {
      if (val === "") return;
      maxC = Math.max(maxC, ci);
      const n = Number(val.replace(/,/g, ""));
      const isNum = val.trim() !== "" && /^-?\d+(\.\d+)?$/.test(val.trim());
      sheet.cells[cellKey(ri, ci)] = { v: isNum ? n : val };
    });
  });
  sheet.rows = Math.max(100, rows.length + 10);
  sheet.cols = Math.max(26, maxC + 2);
  return { sheets: [sheet], active: 0 };
}

export function exportCsv(sheet: SheetData, display: (r: number, c: number) => string, name: string) {
  let maxR = 0, maxC = 0;
  for (const key of Object.keys(sheet.cells)) {
    const p = parseCellKey(key);
    if (p) { maxR = Math.max(maxR, p.r); maxC = Math.max(maxC, p.c); }
  }
  const lines: string[] = [];
  for (let r = 0; r <= maxR; r++) {
    const vals: string[] = [];
    for (let c = 0; c <= maxC; c++) {
      let v = display(r, c);
      if (/[",\n]/.test(v)) v = `"${v.replace(/"/g, '""')}"`;
      vals.push(v);
    }
    lines.push(vals.join(","));
  }
  const { download, safeFileName } = { download: (b: Blob, f: string) => downloadBlob(b, f), safeFileName: (s: string) => s };
  void download;
  downloadBlob(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), `${safeName(name)}.csv`);
}

function safeName(n: string) { return n.replace(/[\\/:*?"<>|]+/g, "-").trim() || "Untitled"; }
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 800);
}

export { colName, colIndex, parseRange, uid };
