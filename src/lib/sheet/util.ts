/* Spreadsheet helpers: cell refs, ranges, number formatting. */
import type { CellStyle, SheetData } from "../types";

export const DEFAULT_ROW_H = 24;
export const DEFAULT_COL_W = 96;
export const HEADER_H = 26;
export const ROWNUM_W = 46;

export function colName(index: number): string {
  let s = "";
  let n = index;
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

export function colIndex(name: string): number {
  let n = 0;
  for (const ch of name.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function cellKey(r: number, c: number): string {
  return `${colName(c)}${r + 1}`;
}

export function parseCellKey(key: string): { r: number; c: number } | null {
  const m = key.match(/^([A-Z]+)(\d+)$/i);
  if (!m) return null;
  return { c: colIndex(m[1]), r: Number(m[2]) - 1 };
}

export interface Range { r1: number; c1: number; r2: number; c2: number }

export function parseRange(a1: string): Range | null {
  const m = a1.trim().match(/^([A-Za-z]+\d+)\s*:\s*([A-Za-z]+\d+)$/);
  if (!m) {
    const single = parseCellKey(a1.trim());
    if (!single) return null;
    return { r1: single.r, c1: single.c, r2: single.r, c2: single.c };
  }
  const a = parseCellKey(m[1]);
  const b = parseCellKey(m[2]);
  if (!a || !b) return null;
  return { r1: Math.min(a.r, b.r), c1: Math.min(a.c, b.c), r2: Math.max(a.r, b.r), c2: Math.max(a.c, b.c) };
}

export function rangeString(sel: Range): string {
  return `${cellKey(Math.min(sel.r1, sel.r2), Math.min(sel.c1, sel.c2))}:${cellKey(Math.max(sel.r1, sel.r2), Math.max(sel.c1, sel.c2))}`;
}

export function normalizeRange(sel: Range): Range {
  return { r1: Math.min(sel.r1, sel.r2), c1: Math.min(sel.c1, sel.c2), r2: Math.max(sel.r1, sel.r2), c2: Math.max(sel.c1, sel.c2) };
}

export function rangesOverlap(a: Range, b: Range): boolean {
  const an = normalizeRange(a), bn = normalizeRange(b);
  return an.r1 <= bn.r2 && bn.r1 <= an.r2 && an.c1 <= bn.c2 && bn.c1 <= an.c2;
}

export function rangeCells(a: Range): Array<{ r: number; c: number }> {
  const n = normalizeRange(a);
  const out: Array<{ r: number; c: number }> = [];
  for (let r = n.r1; r <= n.r2; r++) for (let c = n.c1; c <= n.c2; c++) out.push({ r, c });
  return out;
}

/* merges */
export function mergeAnchor(sheet: SheetData, r: number, c: number): { r: number; c: number; span: { rs: number; cs: number } } {
  for (const m of sheet.merges) {
    const rg = parseRange(m);
    if (rg && r >= rg.r1 && r <= rg.r2 && c >= rg.c1 && c <= rg.c2) {
      return { r: rg.r1, c: rg.c1, span: { rs: rg.r2 - rg.r1 + 1, cs: rg.c2 - rg.c1 + 1 } };
    }
  }
  return { r, c, span: { rs: 1, cs: 1 } };
}

export function isMergeStart(sheet: SheetData, r: number, c: number): boolean {
  for (const m of sheet.merges) {
    const rg = parseRange(m);
    if (rg && rg.r1 === r && rg.c1 === c) return true;
  }
  return false;
}

export function mergeAt(sheet: SheetData, r: number, c: number): Range | null {
  for (const m of sheet.merges) {
    const rg = parseRange(m);
    if (rg && r >= rg.r1 && r <= rg.r2 && c >= rg.c1 && c <= rg.c2) return rg;
  }
  return null;
}

/* number formatting */
export function formatNumber(v: number, fmt?: string): string {
  if (!fmt || fmt === "General" || fmt === "general") {
    if (Number.isInteger(v)) return String(v);
    const r = Math.round(v * 1e10) / 1e10;
    return String(r);
  }
  try {
    if (fmt === "#,##0") return v.toLocaleString(undefined, { maximumFractionDigits: 0 });
    if (fmt === "#,##0.00") return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (fmt === "#,##0.0") return v.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    if (fmt === "0%") return `${(v * 100).toFixed(0)}%`;
    if (fmt === "0.00%") return `${(v * 100).toFixed(2)}%`;
    if (fmt === "0.00") return v.toFixed(2);
    if (fmt === "0.0") return v.toFixed(1);
    if (fmt.startsWith("PKR")) return `PKR ${v.toLocaleString(undefined, fmt.includes(".00") ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`;
    if (fmt === "$#,##0.00") return `$${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (fmt.startsWith("0.00E")) return v.toExponential(2);
    if (fmt === "#,##0;[Red](#,##0)") return v < 0 ? `(${Math.abs(v).toLocaleString()})` : v.toLocaleString(undefined, { maximumFractionDigits: 0 });
    return String(v);
  } catch {
    return String(v);
  }
}

export const NUM_FMTS = [
  "General", "#,##0", "#,##0.00", "0.00", "0%", "0.00%", "$#,##0.00", "PKR #,##0", "PKR #,##0.00", "#,##0;[Red](#,##0)",
];

/* style helpers */
export function addStyle(sheet: SheetData, patch: Partial<CellStyle>): number {
  // merge patch into each of the styles; dedupe
  const merged: CellStyle = {};
  void merged;
  const key = JSON.stringify(patch);
  const existing = sheet.styles.findIndex((s) => JSON.stringify(s) === key);
  if (existing >= 0) return existing;
  sheet.styles.push(patch);
  return sheet.styles.length - 1;
}

export function styleAt(sheet: SheetData, cell: { s?: number }): CellStyle | undefined {
  return cell.s !== undefined ? sheet.styles[cell.s] : undefined;
}

export function borderCss(edge?: string): string | undefined {
  return edge;
}

export function rowHeight(sheet: SheetData, r: number): number {
  return sheet.rowH[r] ?? DEFAULT_ROW_H;
}
export function colWidth(sheet: SheetData, c: number): number {
  return sheet.colW[c] ?? DEFAULT_COL_W;
}

export function effectiveValue(sheet: SheetData, display: (r: number, c: number) => string, r: number, c: number): string {
  return display(r, c);
}
