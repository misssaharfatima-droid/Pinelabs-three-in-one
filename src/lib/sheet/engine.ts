/* HyperFormula engine wrapper — owns formula evaluation for workbooks. */
import { HyperFormula, type CellValue, type RawCellContent, type SimpleCellRange } from "hyperformula";
import type { Workbook } from "../types";
import { cellKey } from "./util";

export class SheetEngine {
  hf: HyperFormula;
  private sheetIds: number[] = [];

  constructor(public wb: Workbook) {
    this.hf = HyperFormula.buildEmpty({ licenseKey: "gpl-v3" });
    this.syncSheets();
  }

  private syncSheets() {
    while (this.hf.countSheets() > this.wb.sheets.length) {
      const names = this.hf.getSheetNames();
      const lastId = this.hf.getSheetId(names[names.length - 1]);
      if (lastId !== undefined) this.hf.removeSheet(lastId);
    }
    this.sheetIds = [];
    const used = new Set<string>();
    this.wb.sheets.forEach((s, i) => {
      const base = s.name || `Sheet${i + 1}`;
      let name = base;
      let n = 2;
      while (used.has(name)) name = `${base}${n++}`;
      used.add(name);
      s.name = name;
      let id = this.hf.getSheetId(name);
      if (id === undefined) {
        this.hf.addSheet(name);
        id = this.hf.getSheetId(name)!;
        this.loadSheet(i, id);
      }
      this.sheetIds.push(id);
    });
  }

  private loadSheet(idx: number, sheetId?: number) {
    const sheet = this.wb.sheets[idx];
    const id = sheetId ?? this.sheetIds[idx];
    if (id === undefined) return;
    const contents: RawCellContent[][] = [];
    for (let r = 0; r < sheet.rows; r++) {
      const row: RawCellContent[] = [];
      for (let c = 0; c < sheet.cols; c++) {
        const cell = sheet.cells[cellKey(r, c)];
        const v = cell?.v;
        row.push(v === undefined || v === "" || v === null ? null : (v as RawCellContent));
      }
      contents.push(row);
    }
    this.hf.setCellContents({ sheet: id, row: 0, col: 0 }, contents);
  }

  sheetId(idx: number): number {
    return this.sheetIds[idx] ?? 0;
  }

  /** Add a sheet to both the workbook data and the engine. */
  addSheet(name: string) {
    this.hf.addSheet(name);
    const id = this.hf.getSheetId(name)!;
    this.sheetIds.push(id);
  }

  /** Remove sheet at workbook index. */
  removeSheetAt(idx: number) {
    const id = this.sheetIds[idx];
    if (id !== undefined) this.hf.removeSheet(id);
    this.sheetIds.splice(idx, 1);
  }

  renameSheet(idx: number, newName: string) {
    const id = this.sheetIds[idx];
    if (id !== undefined) this.hf.renameSheet(id, newName);
  }

  /** Re-load a sheet's full contents into the engine (after structural growth). */
  reloadSheet(idx: number) {
    this.loadSheet(idx, this.sheetIds[idx]);
  }

  /** Set a cell's raw content (string starting with '=' becomes a formula). */
  setCell(sheetIdx: number, r: number, c: number, raw: string | number | null) {
    const id = this.sheetId(sheetIdx);
    const value = raw === "" ? null : raw;
    this.hf.setCellContents({ sheet: id, row: r, col: c }, [[value as RawCellContent]]);
  }

  getCellValue(sheetIdx: number, r: number, c: number): CellValue {
    const id = this.sheetId(sheetIdx);
    return this.hf.getCellValue({ sheet: id, row: r, col: c });
  }

  display(sheetIdx: number, r: number, c: number, numFmt: (v: number, f?: string) => string, fmt?: string): string {
    const v = this.getCellValue(sheetIdx, r, c);
    return formatCellValue(v, numFmt, fmt);
  }

  serialized(sheetIdx: number, r: number, c: number): string | number | null {
    const id = this.sheetId(sheetIdx);
    const v = this.hf.getCellSerialized({ sheet: id, row: r, col: c });
    if (v === null || v === undefined || v === "") return null;
    if (typeof v === "string" || typeof v === "number") return v;
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    if (typeof v === "object" && v !== null) {
      const err = v as unknown as { value?: unknown };
      if ("value" in err) return String(err.value);
    }
    return null;
  }

  /** Copy a range to a destination top-left, translating relative formulas. */
  copyRange(srcSheet: number, src: { r1: number; c1: number; r2: number; c2: number }, dstSheet: number, dstR: number, dstC: number) {
    const srcId = this.sheetId(srcSheet);
    const dstId = this.sheetId(dstSheet);
    const range: SimpleCellRange = {
      start: { sheet: srcId, row: src.r1, col: src.c1 },
      end: { sheet: srcId, row: src.r2, col: src.c2 },
    };
    this.hf.copy(range);
    this.hf.paste({ sheet: dstId, row: dstR, col: dstC });
    this.hf.clearClipboard();
    const sheet = this.wb.sheets[dstSheet];
    for (let r = 0; r <= src.r2 - src.r1; r++) {
      for (let c = 0; c <= src.c2 - src.c1; c++) {
        const ser = this.serialized(dstSheet, dstR + r, dstC + c);
        const key = cellKey(dstR + r, dstC + c);
        if (ser === null) delete sheet.cells[key];
        else sheet.cells[key] = { ...sheet.cells[key], v: ser };
      }
    }
  }

  ensureSize(sheetIdx: number, rows: number, cols: number) {
    const id = this.sheetId(sheetIdx);
    const sheet = this.wb.sheets[sheetIdx];
    if (rows > sheet.rows) {
      this.hf.addRows(id, [sheet.rows, rows - sheet.rows]);
      sheet.rows = rows;
    }
    if (cols > sheet.cols) {
      this.hf.addColumns(id, [sheet.cols, cols - sheet.cols]);
      sheet.cols = cols;
    }
  }

  destroy() {
    this.hf.destroy();
  }
}

export function formatCellValue(v: CellValue, numFmt: (v: number, f?: string) => string, fmt?: string): string {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return Number.isFinite(v) ? numFmt(v, fmt) : "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "string") return v;
  if (typeof v === "object" && v !== null && "value" in (v as unknown as Record<string, unknown>)) {
    return String((v as unknown as { value: unknown }).value);
  }
  return String(v);
}

export function isNumericLike(s: string): number | null {
  const t = s.trim();
  if (!t || t === "" || t.startsWith("=") || t.startsWith("'")) return null;
  const cleaned = t.replace(/,/g, "");
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
