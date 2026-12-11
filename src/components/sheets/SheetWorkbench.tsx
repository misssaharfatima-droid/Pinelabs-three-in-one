"use client";
/* PINELABS Spreadsheet — virtualized grid, HyperFormula engine, full formatting */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight, WrapText,
  Merge, Ungroup, Pin, ArrowDownAZ, ArrowUpAZ, Filter, BarChart3,
  Search, Download, Upload, Printer, Plus, ChevronDown, Undo2, Redo2, X, Trash2,
  Loader2, ChevronUp, Grid3x3, Eraser, Palette, FileSpreadsheet, Square,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getFile, saveFile, emptySheet } from "@/lib/store";
import { SheetEngine, isNumericLike } from "@/lib/sheet/engine";
import { exportXlsx, importWorkbook, exportCsv, parseCsv } from "@/lib/sheet/io";
import { exportSheetsPdf, printSheet } from "@/lib/sheet/pdf";
import {
  colName, cellKey, parseCellKey, parseRange, rangeString, normalizeRange,
  formatNumber, NUM_FMTS, HEADER_H, ROWNUM_W,
  rowHeight, colWidth, mergeAt, type Range,
} from "@/lib/sheet/util";
import { useToast } from "@/lib/toast";
import { Modal, Dropdown, EmptyState, ProgressBar, Spinner, Tip } from "@/components/ui/bits";
import { useRouter } from "next/navigation";
import { cx } from "@/lib/utils";
import type { Cell, CellStyle, SheetData, Workbook, CondFmtRule, ChartDef } from "@/lib/types";

type SaveState = "saved" | "saving" | "dirty";

interface Editing { r: number; c: number; value: string }

export default function SheetWorkbench({ fileId }: { fileId: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const { push } = useToast();

  const [wb, setWb] = useState<Workbook | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [name, setName] = useState("Untitled spreadsheet");
  const [sel, setSel] = useState<Range>({ r1: 0, c1: 0, r2: 0, c2: 0 });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [rev, setRev] = useState(0);
  const [condOpen, setCondOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [chartType, setChartType] = useState<ChartDef["type"]>("bar");
  const [chartRange, setChartRange] = useState("");
  const [findOpen, setFindOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [filterDialog, setFilterDialog] = useState<{ col: number; values: string[]; chosen: Set<string> } | null>(null);

  const engineRef = useRef<SheetEngine | null>(null);
  const wbRef = useRef<Workbook | null>(null);
  const undoStack = useRef<string[]>([]);
  const redoStack = useRef<string[]>([]);
  const internalClip = useRef<{ raws: string[][]; styles: number[][] } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const dirtyRef = useRef(false);

  const sheetIdx = wb?.active ?? 0;
  const sheet = wb?.sheets[sheetIdx];

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!user) return;
      const rec = await getFile(fileId);
      if (!alive) return;
      if (!rec || rec.kind !== "sheet") { setNotFound(true); return; }
      const w = rec.content as Workbook;
      engineRef.current?.destroy();
      engineRef.current = new SheetEngine(w);
      // ensure the grid covers every populated cell (older saves / imports)
      w.sheets.forEach((sh, idx) => {
        let maxR = 0, maxC = 0;
        for (const key of Object.keys(sh.cells)) {
          const pp = parseCellKey(key);
          if (pp) { maxR = Math.max(maxR, pp.r); maxC = Math.max(maxC, pp.c); }
        }
        engineRef.current!.ensureSize(idx, maxR + 2, maxC + 2);
        engineRef.current!.reloadSheet(idx);
      });
      wbRef.current = w;
      setWb(w);
      setName(rec.name);
      setRev((x) => x + 1);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId, user]);

  useEffect(() => { wbRef.current = wb; }, [wb]);

  const bump = useCallback(() => setRev((x) => x + 1), []);

  const flushSave = useCallback(async () => {
    const w = wbRef.current;
    if (!w || !user) return;
    dirtyRef.current = false;
    setSaveState("saving");
    try {
      await saveFile(fileId, w);
      setSaveState("saved");
    } catch {
      setSaveState("dirty");
    }
  }, [fileId, user]);

  const scheduleSave = useCallback(() => {
    dirtyRef.current = true;
    setSaveState("dirty");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flushSave, 1000);
  }, [flushSave]);

  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => { if (dirtyRef.current) { e.preventDefault(); flushSave(); } };
    window.addEventListener("beforeunload", onBefore);
    return () => window.removeEventListener("beforeunload", onBefore);
  }, [flushSave]);

  /* undo / redo */
  const pushUndo = useCallback(() => {
    const w = wbRef.current;
    if (!w) return;
    undoStack.current.push(JSON.stringify(w));
    if (undoStack.current.length > 60) undoStack.current.shift();
    redoStack.current = [];
  }, []);

  const restoreWb = useCallback((json: string) => {
    const w = JSON.parse(json) as Workbook;
    engineRef.current?.destroy();
    engineRef.current = new SheetEngine(w);
    wbRef.current = w;
    setWb(w);
    setRev((x) => x + 1);
    scheduleSave();
  }, [scheduleSave]);

  const doUndo = useCallback(() => {
    const prev = undoStack.current.pop();
    if (!prev || !wbRef.current) return;
    redoStack.current.push(JSON.stringify(wbRef.current));
    restoreWb(prev);
  }, [restoreWb]);

  const doRedo = useCallback(() => {
    const next = redoStack.current.pop();
    if (!next || !wbRef.current) return;
    undoStack.current.push(JSON.stringify(wbRef.current));
    restoreWb(next);
  }, [restoreWb]);

  /* display value of a cell via engine */
  const valueDisplay = useCallback((r: number, c: number): string => {
    const w = wbRef.current;
    const eng = engineRef.current;
    if (!w || !eng) return "";
    const sh = w.sheets[w.active];
    if (!sh) return "";
    const cell = sh.cells[cellKey(r, c)];
    const st = cell?.s !== undefined ? sh.styles[cell.s] : undefined;
    const v = eng.getCellValue(w.active, r, c);
    if (v === null || v === undefined || v === "") return "";
    if (typeof v === "number") return formatNumber(v, st?.numFmt);
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    if (typeof v === "object" && v !== null && "value" in (v as object)) return String((v as { value: unknown }).value);
    return String(v);
  }, []);

  const commitEdit = useCallback((value: string, move: "down" | "right" | "none" = "down") => {
    const w = wbRef.current;
    const eng = engineRef.current;
    if (!w || !eng || !editing) return;
    const sh = w.sheets[w.active];
    pushUndo();
    const { r, c } = editing;
    setEditing(null);
    if (value === "") {
      eng.setCell(w.active, r, c, null);
      delete sh.cells[cellKey(r, c)];
    } else {
      const num = isNumericLike(value);
      const raw: string | number = value.startsWith("=") ? value : num !== null ? num : value;
      eng.setCell(w.active, r, c, raw);
      sh.cells[cellKey(r, c)] = { ...(sh.cells[cellKey(r, c)] ?? {}), v: raw };
    }
    bump();
    scheduleSave();
    if (move === "down") setSel({ r1: r + 1, c1: c, r2: r + 1, c2: c });
    if (move === "right") setSel({ r1: r, c1: c + 1, r2: r, c2: c + 1 });
    gridRef.current?.focus();
  }, [editing, pushUndo, bump, scheduleSave]);

  const ensureStyle = (patch: Partial<CellStyle>): number => {
    if (!sheet) return -1;
    const key = JSON.stringify(patch);
    const idx = sheet.styles.findIndex((x) => JSON.stringify(x) === key);
    if (idx >= 0) return idx;
    sheet.styles.push(patch);
    return sheet.styles.length - 1;
  };

  const applyStyleToSel = (patch: Partial<CellStyle>, toggle = false) => {
    if (!sheet) return;
    pushUndo();
    const n = normalizeRange(sel);
    let currentlySet = true;
    if (toggle) {
      outer: for (let r = n.r1; r <= n.r2; r++) {
        for (let c = n.c1; c <= n.c2; c++) {
          const cell = sheet.cells[cellKey(r, c)];
          const st = cell?.s !== undefined ? sheet.styles[cell.s] : undefined;
          const has = Object.entries(patch).every(([k, v]) => (st as Record<string, unknown>)?.[k] === v);
          if (!has) { currentlySet = false; break outer; }
        }
      }
    }
    const effective = toggle && currentlySet
      ? Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) as Partial<CellStyle>
      : patch;
    for (let r = n.r1; r <= n.r2; r++) {
      for (let c = n.c1; c <= n.c2; c++) {
        const key = cellKey(r, c);
        const cell: Cell = { ...(sheet.cells[key] ?? {}) };
        const cur: CellStyle = cell.s !== undefined ? { ...sheet.styles[cell.s] } : {};
        const merged = { ...cur, ...effective } as Record<string, unknown>;
        for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k];
        const clean = merged as unknown as CellStyle;
        if (Object.keys(clean).length === 0) delete cell.s;
        else cell.s = ensureStyle(clean);
        if (Object.keys(cell).length === 0) delete sheet.cells[key]; else sheet.cells[key] = cell;
      }
    }
    bump();
    scheduleSave();
  };

  const activeStyle = useMemo(() => {
    if (!sheet) return undefined;
    const cell = sheet.cells[cellKey(sel.r1, sel.c1)];
    return cell?.s !== undefined ? sheet.styles[cell.s] : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, sel, rev]);

  const toggleMerge = () => {
    if (!sheet) return;
    const n = normalizeRange(sel);
    if (n.r1 === n.r2 && n.c1 === n.c2) { push("info", "Select multiple cells to merge"); return; }
    pushUndo();
    const rs = rangeString(sel);
    const existing = sheet.merges.indexOf(rs);
    if (existing >= 0) sheet.merges.splice(existing, 1);
    else sheet.merges.push(rs);
    bump(); scheduleSave();
  };

  const freezeTo = (rows: number, cols: number) => {
    if (!sheet) return;
    sheet.frozen = { r: rows, c: cols };
    bump(); scheduleSave();
    push("info", rows || cols ? `Frozen: ${rows} row(s), ${cols} column(s)` : "Freeze cleared");
  };

  const sortSel = (dir: "asc" | "desc") => {
    if (!sheet || !engineRef.current) return;
    const n = normalizeRange(sel);
    if (n.r1 === n.r2) { push("info", "Select the rows you want to sort"); return; }
    pushUndo();
    const col = n.c1;
    const rowsData: Array<{ srcR: number; sortKey: string | number }> = [];
    for (let r = n.r1; r <= n.r2; r++) {
      const v = engineRef.current.getCellValue(sheetIdx, r, col);
      const key = typeof v === "number" ? v : String(v ?? "").toLowerCase();
      rowsData.push({ srcR: r, sortKey: key });
    }
    rowsData.sort((a, b) => {
      if (typeof a.sortKey === "number" && typeof b.sortKey === "number") return dir === "asc" ? a.sortKey - b.sortKey : b.sortKey - a.sortKey;
      const cmp = String(a.sortKey).localeCompare(String(b.sortKey), undefined, { numeric: true });
      return dir === "asc" ? cmp : -cmp;
    });
    // snapshot source rows (raw + style), then write back in new order
    const snapshot: Array<Record<string, Cell>> = rowsData.map((row) => {
      const rowCells: Record<string, Cell> = {};
      for (let c = n.c1; c <= n.c2; c++) {
        const cell = sheet.cells[cellKey(row.srcR, c)];
        if (cell) rowCells[cellKey(row.srcR, c)] = { ...cell };
      }
      return rowCells;
    });
    let hadFormulas = false;
    rowsData.forEach((row, i) => {
      const dstR = n.r1 + i;
      const srcRow = snapshot[i];
      for (let c = n.c1; c <= n.c2; c++) {
        const srcKey = cellKey(row.srcR, c);
        const dstKey = cellKey(dstR, c);
        const srcCell = srcRow[srcKey];
        let v: string | number | null = srcCell?.v ?? null;
        if (typeof v === "string" && v.startsWith("=")) {
          hadFormulas = true;
          const out = engineRef.current!.getCellValue(sheetIdx, row.srcR, c);
          v = typeof out === "number" ? out : String(out ?? "");
        }
        engineRef.current!.setCell(sheetIdx, dstR, c, v);
        delete sheet.cells[dstKey];
        if (v !== null) {
          const nc: Cell = { v };
          if (srcCell?.s !== undefined) nc.s = srcCell.s;
          sheet.cells[dstKey] = nc;
        }
      }
    });
    bump(); scheduleSave();
    push("success", `Sorted ${dir === "asc" ? "A→Z" : "Z→A"} by column ${colName(col)}`, hadFormulas ? "Formulas in the sorted range became static values." : undefined);
  };

  const insertRows = () => {
    if (!sheet || !engineRef.current) return;
    pushUndo();
    const at = normalizeRange(sel).r1;
    sheet.rows += 1;
    engineRef.current.ensureSize(sheetIdx, sheet.rows, sheet.cols);
    const entries = Object.entries(sheet.cells).map(([k, v]) => ({ p: parseCellKey(k)!, v })).filter((e) => e.p);
    const newCells: Record<string, Cell> = {};
    for (const e of entries) newCells[cellKey(e.p.r >= at ? e.p.r + 1 : e.p.r, e.p.c)] = e.v;
    sheet.cells = newCells;
    const newRowH: Record<number, number> = {};
    for (const [k, v] of Object.entries(sheet.rowH)) { const nn = Number(k); newRowH[nn >= at ? nn + 1 : nn] = v; }
    sheet.rowH = newRowH;
    bump(); scheduleSave();
  };

  const deleteRows = () => {
    if (!sheet) return;
    pushUndo();
    const n = normalizeRange(sel);
    const count = n.r2 - n.r1 + 1;
    const entries = Object.entries(sheet.cells).map(([k, v]) => ({ p: parseCellKey(k)!, v })).filter((e) => e.p);
    const newCells: Record<string, Cell> = {};
    for (const e of entries) {
      if (e.p.r >= n.r1 && e.p.r <= n.r2) continue;
      newCells[cellKey(e.p.r > n.r2 ? e.p.r - count : e.p.r, e.p.c)] = e.v;
    }
    sheet.cells = newCells;
    sheet.rows = Math.max(10, sheet.rows - count);
    bump(); scheduleSave();
  };

  const insertCols = () => {
    if (!sheet || !engineRef.current) return;
    pushUndo();
    const at = normalizeRange(sel).c1;
    sheet.cols += 1;
    engineRef.current.ensureSize(sheetIdx, sheet.rows, sheet.cols);
    const entries = Object.entries(sheet.cells).map(([k, v]) => ({ p: parseCellKey(k)!, v })).filter((e) => e.p);
    const newCells: Record<string, Cell> = {};
    for (const e of entries) newCells[cellKey(e.p.r, e.p.c >= at ? e.p.c + 1 : e.p.c)] = e.v;
    sheet.cells = newCells;
    const newColW: Record<number, number> = {};
    for (const [k, v] of Object.entries(sheet.colW)) { const nn = Number(k); newColW[nn >= at ? nn + 1 : nn] = v; }
    sheet.colW = newColW;
    bump(); scheduleSave();
  };

  const deleteCols = () => {
    if (!sheet) return;
    pushUndo();
    const n = normalizeRange(sel);
    const count = n.c2 - n.c1 + 1;
    const entries = Object.entries(sheet.cells).map(([k, v]) => ({ p: parseCellKey(k)!, v })).filter((e) => e.p);
    const newCells: Record<string, Cell> = {};
    for (const e of entries) {
      if (e.p.c >= n.c1 && e.p.c <= n.c2) continue;
      newCells[cellKey(e.p.r, e.p.c > n.c2 ? e.p.c - count : e.p.c)] = e.v;
    }
    sheet.cells = newCells;
    sheet.cols = Math.max(5, sheet.cols - count);
    bump(); scheduleSave();
  };

  const clearSel = () => {
    if (!sheet || !engineRef.current) return;
    pushUndo();
    const n = normalizeRange(sel);
    for (let r = n.r1; r <= n.r2; r++) {
      for (let c = n.c1; c <= n.c2; c++) {
        engineRef.current.setCell(sheetIdx, r, c, null);
        delete sheet.cells[cellKey(r, c)];
      }
    }
    bump(); scheduleSave();
  };

  const copySel = (cut = false) => {
    if (!sheet) return;
    const n = normalizeRange(sel);
    const raws: string[][] = [];
    const styles: number[][] = [];
    for (let r = n.r1; r <= n.r2; r++) {
      const rawRow: string[] = [];
      const stRow: number[] = [];
      for (let c = n.c1; c <= n.c2; c++) {
        rawRow.push(String(sheet.cells[cellKey(r, c)]?.v ?? ""));
        stRow.push(sheet.cells[cellKey(r, c)]?.s ?? -1);
      }
      raws.push(rawRow); styles.push(stRow);
    }
    internalClip.current = { raws, styles };
    const tsv = raws.map((_, i) => Array.from({ length: raws[i].length }, (_, j) => valueDisplay(n.r1 + i, n.c1 + j)).join("\t")).join("\n");
    navigator.clipboard?.writeText(tsv).catch(() => {});
    if (cut) clearSel();
    push(cut ? "info" : "success", cut ? "Cut" : "Copied", `${n.r2 - n.r1 + 1}×${n.c2 - n.c1 + 1} cells`);
  };

  const pasteAt = useCallback(async () => {
    if (!sheet || !engineRef.current) return;
    pushUndo();
    let raws: string[][] | null = internalClip.current?.raws ?? null;
    let styles: number[][] | null = internalClip.current?.styles ?? null;
    if (!raws) {
      try {
        const text = await navigator.clipboard.readText();
        if (text && text.trim()) {
          raws = text.replace(/\r\n?/g, "\n").split("\n").filter((l, i, a) => i < a.length - 1 || l !== "").map((line) => line.split("\t"));
          styles = null;
        }
      } catch { /* clipboard blocked */ }
      if (!raws) { push("warn", "Nothing to paste"); return; }
    }
    const n = normalizeRange(sel);
    const r0 = n.r1, c0 = n.c1;
    for (let i = 0; i < raws.length; i++) {
      for (let j = 0; j < raws[i].length; j++) {
        const v = raws[i][j];
        const r = r0 + i, c = c0 + j;
        if (r >= sheet.rows || c >= sheet.cols) continue;
        const num = isNumericLike(v);
        const raw: string | number | null = v === "" ? null : v.startsWith("=") ? v : num !== null ? num : v;
        engineRef.current.setCell(sheetIdx, r, c, raw);
        const key = cellKey(r, c);
        if (raw === null) delete sheet.cells[key];
        else {
          const cell: Cell = { v: raw };
          const sid = styles?.[i]?.[j];
          if (sid !== undefined && sid >= 0) cell.s = sid;
          sheet.cells[key] = cell;
        }
      }
    }
    setSel({ r1: r0, c1: c0, r2: r0 + raws.length - 1, c2: c0 + Math.max(...raws.map((r) => r.length)) - 1 });
    bump(); scheduleSave();
    push("success", "Pasted");
  }, [sheet, sheetIdx, sel, pushUndo, bump, scheduleSave, push]);

  const addChart = () => {
    if (!sheet) return;
    const rg = chartRange || rangeString(sel);
    if (!parseRange(rg)) { push("warn", "Invalid range"); return; }
    sheet.charts.push({ id: `${Date.now()}`, type: chartType, title: `Chart ${sheet.charts.length + 1}`, range: rg });
    setChartOpen(false);
    bump(); scheduleSave();
    push("success", "Chart added");
  };

  const chartData = (def: ChartDef) => {
    if (!sheet || !engineRef.current) return { labels: [] as string[], series: [] as Array<{ name: string; values: number[] }> };
    const rg = parseRange(def.range);
    if (!rg) return { labels: [], series: [] };
    const labels: string[] = [];
    const series: Array<{ name: string; values: number[] }> = [];
    for (let c = rg.c1; c <= rg.c2; c++) {
      const nameV = engineRef.current.getCellValue(sheetIdx, rg.r1, c);
      const name = typeof nameV === "string" ? nameV : colName(c);
      const values: number[] = [];
      for (let r = rg.r1 + 1; r <= rg.r2; r++) {
        const v = engineRef.current.getCellValue(sheetIdx, r, c);
        if (typeof v === "number") values.push(v);
      }
      series.push({ name, values });
    }
    for (let r = rg.r1 + 1; r <= rg.r2; r++) {
      const v = engineRef.current.getCellValue(sheetIdx, r, rg.c1);
      labels.push(typeof v === "string" ? v : String(r));
    }
    return { labels, series };
  };

  const aggregates = useMemo(() => {
    if (!sheet || !engineRef.current) return null;
    const n = normalizeRange(sel);
    const nums: number[] = [];
    let count = 0;
    for (let r = n.r1; r <= n.r2; r++) {
      for (let c = n.c1; c <= n.c2; c++) {
        const v = engineRef.current.getCellValue(sheetIdx, r, c);
        if (v !== null && v !== undefined && v !== "") count++;
        if (typeof v === "number" && Number.isFinite(v)) nums.push(v);
      }
    }
    if (count === 0) return null;
    const sum = nums.reduce((a, b) => a + b, 0);
    return { count, sum, avg: nums.length ? sum / nums.length : null, min: nums.length ? Math.min(...nums) : null, max: nums.length ? Math.max(...nums) : null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, rev, sheet, sheetIdx]);

  function applyBorders(op: string) {
    if (!sheet) return;
    const n = normalizeRange(sel);
    const line = "1px solid #8AA39A";
    pushUndo();
    for (let r = n.r1; r <= n.r2; r++) {
      for (let c = n.c1; c <= n.c2; c++) {
        const key = cellKey(r, c);
        const cell: Cell = { ...(sheet.cells[key] ?? {}) };
        const cur: CellStyle = cell.s !== undefined ? { ...sheet.styles[cell.s] } : {};
        const b = { ...(cur.border ?? {}) } as Record<string, string>;
        if (op === "all") { b.t = line; b.r = line; b.b = line; b.l = line; }
        else if (op === "outer") {
          if (r === n.r1) b.t = line;
          if (r === n.r2) b.b = line;
          if (c === n.c1) b.l = line;
          if (c === n.c2) b.r = line;
        } else { delete b.t; delete b.r; delete b.b; delete b.l; }
        if (Object.keys(b).length === 0) delete cur.border; else cur.border = b as CellStyle["border"];
        if (Object.keys(cur).length === 0) delete cell.s; else cell.s = ensureStyle(cur);
        if (Object.keys(cell).length === 0) delete sheet.cells[key]; else sheet.cells[key] = cell;
      }
    }
    bump(); scheduleSave();
  }

  function openFilter() {
    if (!sheet) return;
    if (sheet.filter) { sheet.filter = null; bump(); scheduleSave(); push("info", "Filter cleared"); return; }
    openFilterForCol(normalizeRange(sel).c1);
  }

  function openFilterForCol(col: number) {
    if (!sheet) return;
    const vals = new Set<string>();
    for (let r = 0; r < sheet.rows; r++) {
      const cell = sheet.cells[cellKey(r, col)];
      if (cell && cell.v !== null && cell.v !== undefined && cell.v !== "") vals.add(valueDisplay(r, col));
    }
    if (vals.size === 0) { push("info", "Nothing to filter in this column"); return; }
    setFilterDialog({ col, values: Array.from(vals).sort(), chosen: new Set(vals) });
  }

  if (notFound) {
    return <div className="flex h-full items-center justify-center px-6"><EmptyState icon={<FileSpreadsheet size={26} />} title="Spreadsheet not found" action={<button className="btn btn-primary" onClick={() => router.push("/sheets")}>Back to Spreadsheets</button>} /></div>;
  }
  if (!wb || !sheet || !engineRef.current) {
    return <div className="flex h-full items-center justify-center"><Loader2 className="spin text-brand" size={26} /></div>;
  }

  const saveBadge = saveState === "saved" ? <span className="text-[11px] text-ink3">Saved ✓</span> : saveState === "saving" ? <span className="text-[11px] text-ink3">Saving…</span> : <span className="text-[11px] text-warn">Unsaved</span>;
  const nSel = normalizeRange(sel);
  const activeRaw = String(sheet.cells[cellKey(nSel.r1, nSel.c1)]?.v ?? "");

  return (
    <div className="flex h-full flex-col" style={{ background: "var(--bg)" }}>
      {/* toolbar */}
      <div className="no-print flex flex-wrap items-center gap-1 border-b bg-surface px-2 py-1.5">
        <Tip label="Undo"><button className="icon-btn" onClick={doUndo}><Undo2 size={15} /></button></Tip>
        <Tip label="Redo"><button className="icon-btn" onClick={doRedo}><Redo2 size={15} /></button></Tip>
        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />
        <Tip label="Bold"><button className={cx("icon-btn", activeStyle?.b && "active")} onClick={() => applyStyleToSel({ b: true }, true)}><Bold size={15} /></button></Tip>
        <Tip label="Italic"><button className={cx("icon-btn", activeStyle?.i && "active")} onClick={() => applyStyleToSel({ i: true }, true)}><Italic size={15} /></button></Tip>
        <Tip label="Underline"><button className={cx("icon-btn", activeStyle?.u && "active")} onClick={() => applyStyleToSel({ u: true }, true)}><Underline size={15} /></button></Tip>
        <Tip label="Strikethrough"><button className={cx("icon-btn", activeStyle?.s && "active")} onClick={() => applyStyleToSel({ s: true }, true)}><Strikethrough size={15} /></button></Tip>
        <Tip label="Text color"><label className="icon-btn relative cursor-pointer">
          <Palette size={15} />
          <input type="color" className="absolute inset-0 opacity-0 cursor-pointer" onChange={(e) => applyStyleToSel({ color: e.target.value })} />
        </label></Tip>
        <Tip label="Fill color"><label className="icon-btn relative cursor-pointer">
          <Square size={13} fill={activeStyle?.bg ?? "currentColor"} />
          <input type="color" defaultValue="#E3F3EB" className="absolute inset-0 opacity-0 cursor-pointer" onChange={(e) => applyStyleToSel({ bg: e.target.value })} />
        </label></Tip>
        <Tip label="Borders"><Dropdown width={180} button={() => <button className="icon-btn"><Grid3x3 size={15} /></button>}>
          {(close) => (
            <>
              {[["all", "All borders"], ["outer", "Outer border"], ["none", "No borders"]].map(([op, l]) => (
                <button key={op} className="menu-item" onClick={() => { applyBorders(op); close(); }}>{l}</button>
              ))}
            </>
          )}
        </Dropdown></Tip>
        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />
        <Tip label="Align left"><button className={cx("icon-btn", activeStyle?.align === "left" && "active")} onClick={() => applyStyleToSel({ align: "left" })}><AlignLeft size={15} /></button></Tip>
        <Tip label="Center"><button className={cx("icon-btn", activeStyle?.align === "center" && "active")} onClick={() => applyStyleToSel({ align: "center" })}><AlignCenter size={15} /></button></Tip>
        <Tip label="Align right"><button className={cx("icon-btn", activeStyle?.align === "right" && "active")} onClick={() => applyStyleToSel({ align: "right" })}><AlignRight size={15} /></button></Tip>
        <Tip label="Wrap text"><button className={cx("icon-btn", activeStyle?.wrap && "active")} onClick={() => applyStyleToSel({ wrap: !activeStyle?.wrap })}><WrapText size={15} /></button></Tip>
        <Tip label="Number format"><Dropdown width={200} button={() => <button className="btn btn-ghost !px-2 !py-1.5 text-[12px]">{activeStyle?.numFmt ?? "General"} <ChevronDown size={11} /></button>}>
          {(close) => (
            <>
              {NUM_FMTS.map((f) => (
                <button key={f} className="menu-item" onClick={() => { applyStyleToSel({ numFmt: f === "General" ? undefined : f }); close(); }}>{f}</button>
              ))}
            </>
          )}
        </Dropdown></Tip>
        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />
        <Tip label={sheet.merges.includes(rangeString(sel)) ? "Unmerge" : "Merge cells"}>
          <button className={cx("icon-btn", sheet.merges.includes(rangeString(sel)) && "active")} onClick={toggleMerge}>
            {sheet.merges.includes(rangeString(sel)) ? <Ungroup size={15} /> : <Merge size={15} />}
          </button>
        </Tip>
        <Tip label="Freeze panes"><Dropdown width={230} button={() => <button className={cx("icon-btn", (sheet.frozen.r > 0 || sheet.frozen.c > 0) && "active")}><Pin size={15} /></button>}>
          {(close) => (
            <>
              <button className="menu-item" onClick={() => { freezeTo(nSel.r1, nSel.c1); close(); }}>Freeze at selection</button>
              <button className="menu-item" onClick={() => { freezeTo(nSel.r1, sheet.frozen.c); close(); }}>Freeze rows above selection</button>
              <button className="menu-item" onClick={() => { freezeTo(sheet.frozen.r, nSel.c1); close(); }}>Freeze cols left of selection</button>
              <button className="menu-item" onClick={() => { freezeTo(0, 0); close(); }}>Unfreeze all</button>
            </>
          )}
        </Dropdown></Tip>
        <Tip label="Sort A→Z"><button className="icon-btn" onClick={() => sortSel("asc")}><ArrowDownAZ size={15} /></button></Tip>
        <Tip label="Sort Z→A"><button className="icon-btn" onClick={() => sortSel("desc")}><ArrowUpAZ size={15} /></button></Tip>
        <Tip label="Filter column"><button className={cx("icon-btn", sheet.filter && "active")} onClick={openFilter}><Filter size={15} /></button></Tip>
        <Tip label="Conditional formatting"><button className={cx("icon-btn", sheet.condFmt.length > 0 && "active")} onClick={() => setCondOpen(true)}><Palette size={15} /></button></Tip>
        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />
        <Tip label="Insert chart"><button className="icon-btn" onClick={() => { setChartRange(rangeString(sel)); setChartOpen(true); }}><BarChart3 size={15} /></button></Tip>
        <Tip label="Find & replace"><button className={cx("icon-btn", findOpen && "active")} onClick={() => setFindOpen((o) => !o)}><Search size={15} /></button></Tip>
        <span className="ml-auto flex items-center gap-1.5">
          <Tip label="Import XLSX / CSV"><button className="btn btn-ghost !px-2.5 !py-1.5" onClick={() => setImportOpen(true)}><Upload size={14} /> Import</button></Tip>
          <Dropdown align="right" width={240} button={() => <button className="btn btn-primary !py-1.5"><Download size={14} /> Download <ChevronDown size={12} /></button>}>
            {(close) => (
              <>
                <button className="menu-item" onClick={async () => { close(); setProgress({ pct: 25, label: "Building XLSX" }); try { await exportXlsx(wb, name); push("success", "XLSX downloaded", "Values, formulas, colors & widths preserved."); } catch (e) { push("error", "Export failed", String(e)); } finally { setTimeout(() => setProgress(null), 300); } }}><FileSpreadsheet size={14} /> Excel workbook (.xlsx)</button>
                <button className="menu-item" onClick={() => { close(); exportCsv(sheet, valueDisplay, name); push("success", "CSV downloaded"); }}><FileSpreadsheet size={14} /> CSV (active sheet)</button>
                <button className="menu-item" onClick={async () => { close(); setProgress({ pct: 10, label: "Rendering PDF" }); try { await exportSheetsPdf(wb, name, { display: (sh, r, c) => { const idx = wb.sheets.indexOf(sh); const eng = engineRef.current!; const cell = sh.cells[cellKey(r, c)]; const st = cell?.s !== undefined ? sh.styles[cell.s] : undefined; const v = eng.getCellValue(idx, r, c); if (v === null || v === "" || v === undefined) return ""; if (typeof v === "number") return formatNumber(v, st?.numFmt); return String(v); } }); push("success", "PDF downloaded"); } catch (e) { push("error", "PDF failed", String(e)); } finally { setTimeout(() => setProgress(null), 300); } }}><FileSpreadsheet size={14} /> PDF (all sheets)</button>
                <button className="menu-item" onClick={() => { close(); printSheet(sheet, valueDisplay); }}><Printer size={14} /> Print active sheet</button>
              </>
            )}
          </Dropdown>
        </span>
      </div>

      {/* formula bar */}
      <div className="no-print flex items-stretch gap-1.5 border-b bg-surface px-2 py-1">
        <div className="flex min-w-[86px] items-center justify-center rounded-md border px-2 text-[12px] font-semibold" style={{ borderColor: "var(--border-strong)" }}>
          {cellKey(nSel.r1, nSel.c1)}{(nSel.r1 !== nSel.r2 || nSel.c1 !== nSel.c2) ? `:${cellKey(nSel.r2, nSel.c2)}` : ""}
        </div>
        <span className="flex items-center px-0.5 text-[12px] italic text-ink3">fx</span>
        <input
          className="flex-1 rounded-md border bg-surface px-2 py-1 outline-none focus:border-brand"
          style={{ borderColor: "var(--border-strong)", fontFamily: "ui-monospace, SFMono-Regular, monospace", fontSize: 12.5, color: "var(--text)" }}
          value={editing ? editing.value : activeRaw}
          onChange={(e) => { if (editing) setEditing({ ...editing, value: e.target.value }); else setEditing({ r: nSel.r1, c: nSel.c1, value: e.target.value }); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); commitEdit((e.target as HTMLInputElement).value, "down"); }
            if (e.key === "Escape") { setEditing(null); gridRef.current?.focus(); }
          }}
          placeholder="Value or =FORMULA — e.g. =SUM(A1:A10)"
        />
      </div>

      {/* grid */}
      <SheetGrid
        wb={wb}
        sheetIdx={sheetIdx}
        sheet={sheet}
        engine={engineRef.current}
        sel={sel}
        setSel={setSel}
        editing={editing}
        setEditing={setEditing}
        commitEdit={commitEdit}
        display={valueDisplay}
        gridRef={gridRef}
        onUndo={doUndo}
        onRedo={doRedo}
        onCopy={copySel}
        onPaste={pasteAt}
        onContext={(x, y) => setCtxMenu({ x, y })}
        bump={bump}
        scheduleSave={scheduleSave}
        pushUndo={pushUndo}
      />

      {/* sheet tabs */}
      <div className="no-print flex items-center gap-1 border-t bg-surface px-2 py-1">
        {wb.sheets.map((sh, i) => (
          <button
            key={sh.id}
            className={cx("group flex items-center gap-1.5 rounded-t-lg border-t-2 px-3 py-1.5 text-[12.5px] font-medium transition-colors", i === wb.active ? "border-brand bg-brandsoft text-brand" : "border-transparent text-ink2 hover:bg-surface3")}
            onClick={() => { wb.active = i; setSel({ r1: 0, c1: 0, r2: 0, c2: 0 }); setEditing(null); bump(); scheduleSave(); }}
            onDoubleClick={() => {
              const nn = prompt("Sheet name:", sh.name);
              if (nn && nn.trim()) { sh.name = nn.trim().slice(0, 31); engineRef.current?.renameSheet(i, sh.name); bump(); scheduleSave(); }
            }}
          >
            {sh.name}
            {wb.sheets.length > 1 && (
              <X size={11} className="opacity-0 transition-opacity hover:text-danger group-hover:opacity-100" onClick={(e) => {
                e.stopPropagation();
                if (confirm(`Delete sheet “${sh.name}”?`)) {
                  const eng = engineRef.current!;
                  eng.removeSheetAt(i);
                  wb.sheets.splice(i, 1);
                  wb.active = Math.max(0, wb.active - 1);
                  bump(); scheduleSave();
                }
              }} />
            )}
          </button>
        ))}
        <button className="icon-btn !h-7 !w-7" title="Add sheet" onClick={() => {
          pushUndo();
          const ns = emptySheet(`Sheet${wb.sheets.length + 1}`);
          engineRef.current!.addSheet(ns.name);
          wb.sheets.push(ns);
          wb.active = wb.sheets.length - 1;
          bump(); scheduleSave();
        }}><Plus size={14} /></button>
        {saveBadge}
        <span className="ml-auto text-[11px] text-ink3">{sheet.rows} rows × {sheet.cols} cols{sheet.filter ? " • filtered" : ""}</span>
      </div>

      {/* status bar */}
      <div className="no-print flex items-center gap-4 border-t bg-surface px-4 py-1 text-[11.5px] text-ink2">
        {aggregates ? (
          <>
            <span>Sum <b className="stat-num text-ink">{formatNumber(aggregates.sum)}</b></span>
            {aggregates.avg !== null && <span>Avg <b className="stat-num text-ink">{formatNumber(+aggregates.avg.toFixed(4))}</b></span>}
            <span>Count <b className="stat-num text-ink">{aggregates.count}</b></span>
            {aggregates.min !== null && <span>Min <b className="stat-num text-ink">{formatNumber(aggregates.min)}</b></span>}
            {aggregates.max !== null && <span>Max <b className="stat-num text-ink">{formatNumber(aggregates.max)}</b></span>}
          </>
        ) : (
          <span>{rangeString(sel)}</span>
        )}
        <span className="ml-auto flex gap-1">
          <button className="btn btn-ghost !py-0.5 text-[11px]" onClick={insertRows}><Plus size={11} /> Row</button>
          <button className="btn btn-ghost !py-0.5 text-[11px]" onClick={insertCols}><Plus size={11} /> Column</button>
        </span>
      </div>

      {/* context menu */}
      {ctxMenu && (
        <>
          <div className="fixed inset-0 z-[140]" onMouseDown={() => setCtxMenu(null)} />
          <div className="menu-pop fixed z-[141] py-1.5" style={{ left: Math.min(ctxMenu.x, window.innerWidth - 230), top: ctxMenu.y, width: 210 }}>
            {([["Cut", () => copySel(true)], ["Copy", () => copySel(false)], ["Paste", () => pasteAt()]] as Array<[string, () => void]>).map(([l, fn]) => (
              <button key={l} className="menu-item" onClick={() => { fn(); setCtxMenu(null); }}>{l}</button>
            ))}
            <div className="menu-sep" />
            <button className="menu-item" onClick={() => { insertRows(); setCtxMenu(null); }}>Insert row above</button>
            <button className="menu-item" onClick={() => { insertCols(); setCtxMenu(null); }}>Insert column left</button>
            <button className="menu-item" onClick={() => { deleteRows(); setCtxMenu(null); }}>Delete row(s)</button>
            <button className="menu-item" onClick={() => { deleteCols(); setCtxMenu(null); }}>Delete column(s)</button>
            <div className="menu-sep" />
            <button className="menu-item" onClick={() => { toggleMerge(); setCtxMenu(null); }}>{sheet.merges.includes(rangeString(sel)) ? "Unmerge cells" : "Merge cells"}</button>
            <button className="menu-item" onClick={() => { clearSel(); setCtxMenu(null); }}><Eraser size={13} /> Clear contents</button>
          </div>
        </>
      )}

      {/* conditional formatting */}
      <CondFmtModal
        open={condOpen}
        onClose={() => setCondOpen(false)}
        rules={sheet.condFmt}
        defaultRange={rangeString(sel)}
        onChange={(rules) => { sheet.condFmt = rules; bump(); scheduleSave(); }}
      />

      {/* chart modal */}
      <Modal open={chartOpen} onClose={() => setChartOpen(false)} title="Insert chart" footer={<><button className="btn btn-ghost" onClick={() => setChartOpen(false)}>Cancel</button><button className="btn btn-primary" onClick={addChart}>Insert</button></>}>
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-2">
            {(["bar", "line", "pie", "area"] as const).map((t) => (
              <button key={t} className={cx("rounded-lg border py-2 text-[12px] font-medium capitalize", chartType === t ? "border-brand bg-brandsoft text-brand" : "border-line")} onClick={() => setChartType(t)}>{t}</button>
            ))}
          </div>
          <label className="block">
            <span className="mb-1 block text-[12px] font-semibold">Data range</span>
            <input className="input font-mono" value={chartRange} onChange={(e) => setChartRange(e.target.value)} placeholder="A1:B12 — first row = series names, first column = labels" />
          </label>
          <p className="text-[11.5px] text-ink3">Charts dock bottom-right and re-calculate live with your formulas.</p>
        </div>
      </Modal>

      {/* charts panel */}
      {sheet.charts.length > 0 && (
        <div className="no-print absolute bottom-20 right-4 z-[90] flex w-[380px] max-w-[85vw] flex-col gap-2" style={{ maxHeight: "45vh", overflowY: "auto" }}>
          {sheet.charts.map((def) => {
            const { labels, series } = chartData(def);
            return (
              <div key={def.id} className="menu-pop p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[12.5px] font-bold">{def.title} <span className="ml-1 font-mono text-[10px] text-ink3">{def.range}</span></span>
                  <div className="flex items-center gap-1">
                    <select className="rounded border bg-surface px-1 py-0.5 text-[11px]" style={{ borderColor: "var(--border)" }} value={def.type} onChange={(e) => { def.type = e.target.value as ChartDef["type"]; bump(); scheduleSave(); }}>
                      {["bar", "line", "pie", "area"].map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <button className="icon-btn !h-6 !w-6" onClick={() => { sheet.charts = sheet.charts.filter((c) => c.id !== def.id); bump(); scheduleSave(); }}><Trash2 size={12} /></button>
                  </div>
                </div>
                <LazyChart def={def} labels={labels} series={series} />
              </div>
            );
          })}
        </div>
      )}

      {findOpen && (
        <SheetFindReplace
          sheet={sheet}
          sheetIdx={sheetIdx}
          engine={engineRef.current}
          onClose={() => setFindOpen(false)}
          onDone={() => { bump(); scheduleSave(); }}
        />
      )}

      {/* import */}
      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import spreadsheet" footer={<button className="btn btn-ghost" onClick={() => setImportOpen(false)}>Cancel</button>}>
        <p className="mb-3 text-[13px] text-ink2">Import <b>.xlsx</b> or <b>.csv</b> — values, formulas, colors, merged cells and widths carry over. This replaces the current workbook.</p>
        <input type="file" accept=".xlsx,.xls,.csv" className="input" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setImportOpen(false);
          try {
            pushUndo();
            const imported = await importWorkbook(f);
            engineRef.current?.destroy();
            engineRef.current = new SheetEngine(imported);
            wbRef.current = imported;
            setWb(imported);
            setRev((x) => x + 1);
            scheduleSave();
            push("success", "Imported", `${imported.sheets.length} sheet(s) from ${f.name}`);
          } catch (err) {
            push("error", "Import failed", err instanceof Error ? err.message : String(err));
          }
        }} />
      </Modal>

      {/* filter dialog */}
      <Modal open={!!filterDialog} onClose={() => setFilterDialog(null)} title={`Filter column ${filterDialog ? colName(filterDialog.col) : ""}`} footer={
        <>
          <button className="btn btn-ghost" onClick={() => { if (sheet) { sheet.filter = null; bump(); scheduleSave(); } setFilterDialog(null); }}>Clear filter</button>
          <button className="btn btn-primary" onClick={() => {
            if (filterDialog && sheet) {
              sheet.filter = filterDialog.chosen.size === filterDialog.values.length ? null : { col: filterDialog.col, allowed: Array.from(filterDialog.chosen) };
              bump(); scheduleSave();
            }
            setFilterDialog(null);
          }}>Apply</button>
        </>
      }>
        <div className="max-h-[300px] overflow-y-auto">
          {filterDialog?.values.map((v) => (
            <label key={v} className="flex items-center gap-2 px-2 py-1.5 text-[13px]">
              <input type="checkbox" checked={filterDialog.chosen.has(v)} onChange={(e) => {
                const set = new Set(filterDialog.chosen);
                if (e.target.checked) set.add(v); else set.delete(v);
                setFilterDialog({ ...filterDialog, chosen: set });
              }} />
              <span className="truncate">{v === "" ? "(empty)" : v}</span>
            </label>
          ))}
        </div>
      </Modal>

      {/* export progress */}
      <Modal open={!!progress} onClose={() => {}} title="Working…">
        {progress && <ProgressBar pct={progress.pct} label={progress.label} />}
        <div className="mt-3 flex items-center gap-2 text-[12px] text-ink3"><Loader2 size={13} className="spin" /> Building your file…</div>
      </Modal>
    </div>
  );
}

/* ══════════ SheetFindReplace ══════════ */
function SheetFindReplace({ sheet, sheetIdx, engine, onClose, onDone }: {
  sheet: SheetData; sheetIdx: number; engine: SheetEngine; onClose: () => void; onDone: () => void;
}) {
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [count, setCount] = useState(0);

  const countMatches = (needle: string) => {
    if (!needle) { setCount(0); return; }
    let n = 0;
    const lower = needle.toLowerCase();
    for (const cell of Object.values(sheet.cells)) {
      if (String(cell.v ?? "").toLowerCase().includes(lower)) n++;
    }
    setCount(n);
  };

  const replaceAll = () => {
    if (!find) return;
    let n = 0;
    for (const [key, cell] of Object.entries(sheet.cells)) {
      const v = String(cell.v ?? "");
      if (v.toLowerCase().includes(find.toLowerCase())) {
        const nv = v.replace(new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), replace);
        const num = isNumericLike(nv);
        const raw: string | number = nv.startsWith("=") ? nv : num !== null ? num : nv;
        const p = parseCellKey(key)!;
        engine.setCell(sheetIdx, p.r, p.c, raw);
        sheet.cells[key] = { ...cell, v: raw };
        n++;
      }
    }
    onDone();
    setCount(0);
    alert(`${n} cell${n === 1 ? "" : "s"} updated.`);
  };

  return (
    <div className="menu-pop anim-pop no-print absolute right-4 top-2 z-[130] w-[300px] p-3" style={{ boxShadow: "var(--shadow-float)" }}>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12px] font-bold">Find &amp; Replace</span>
        <button className="icon-btn !h-6 !w-6" onClick={onClose}><X size={14} /></button>
      </div>
      <div className="space-y-2">
        <div className="flex gap-1.5">
          <input className="input" placeholder="Find…" value={find} onChange={(e) => { setFind(e.target.value); countMatches(e.target.value); }} autoFocus />
          <div className="flex items-center whitespace-nowrap px-1 text-[11px] text-ink3">{count}</div>
        </div>
        <input className="input" placeholder="Replace with…" value={replace} onChange={(e) => setReplace(e.target.value)} />
        <button className="btn btn-primary w-full !py-1.5" disabled={!find || count === 0} onClick={replaceAll}>Replace all</button>
      </div>
    </div>
  );
}

/* ══════════ CondFmtModal ══════════ */
function CondFmtModal({ open, onClose, rules, defaultRange, onChange }: {
  open: boolean; onClose: () => void; rules: CondFmtRule[]; defaultRange: string; onChange: (rules: CondFmtRule[]) => void;
}) {
  const [range, setRange] = useState(defaultRange);
  const [op, setOp] = useState<CondFmtRule["op"]>(">");
  const [value, setValue] = useState("");
  const [bg, setBg] = useState("#FEE4E2");
  const [color, setColor] = useState("#B42318");
  const [bold, setBold] = useState(true);

  useEffect(() => { if (open) setRange(defaultRange); }, [open, defaultRange]);

  return (
    <Modal open={open} onClose={onClose} title="Conditional formatting" wide>
      <div className="space-y-3">
        <div className="grid grid-cols-[1fr_120px_1fr] gap-2">
          <input className="input font-mono" value={range} onChange={(e) => setRange(e.target.value)} placeholder="A1:C50" />
          <select className="input" value={op} onChange={(e) => setOp(e.target.value as CondFmtRule["op"])}>
            {[">", "<", ">=", "<=", "=", "!=", "contains", "notContains"].map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <input className="input" value={value} onChange={(e) => setValue(e.target.value)} placeholder="value / text" />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-[12px]">BG <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-7 w-9 cursor-pointer rounded" /></label>
          <label className="flex items-center gap-1.5 text-[12px]">Text <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-7 w-9 cursor-pointer rounded" /></label>
          <label className="flex items-center gap-1.5 text-[12px]"><input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} /> Bold</label>
          <button className="btn btn-primary ml-auto !py-1.5" onClick={() => {
            if (!parseRange(range)) { alert("Invalid range"); return; }
            onChange([...rules, { id: `${Date.now()}`, range, op, value, bg, color, bold, enabled: true }]);
          }}>Add rule</button>
        </div>
        <div className="space-y-1.5">
          {rules.length === 0 && <p className="py-2 text-center text-[12.5px] text-ink3">No rules yet. Example: highlight scores below 40 in red.</p>}
          {rules.map((r) => (
            <div key={r.id} className="flex items-center gap-2 rounded-lg px-3 py-2 text-[12.5px]" style={{ background: "var(--surface-2)" }}>
              <span className="rounded px-1.5 py-0.5 font-mono text-[11px]" style={{ background: r.bg, color: r.color, fontWeight: r.bold ? 700 : 400 }}>Aa</span>
              <span className="font-mono">{r.range}</span>
              <span>{r.op} “{r.value}”</span>
              <button className="icon-btn ml-auto !h-6 !w-6" onClick={() => onChange(rules.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x)))} title="Toggle rule">
                <ChevronUp size={12} className={r.enabled ? "text-brand" : "text-ink3"} />
              </button>
              <button className="icon-btn !h-6 !w-6" onClick={() => onChange(rules.filter((x) => x.id !== r.id))}><Trash2 size={12} className="text-danger" /></button>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/* ══════════ LazyChart ══════════ */
function LazyChart({ def, labels, series }: {
  def: ChartDef; labels: string[]; series: Array<{ name: string; values: number[] }>;
}) {
  const [el, setEl] = useState<React.ReactElement | null>(null);
  useEffect(() => {
    let alive = true;
    import("recharts").then((R) => {
      if (!alive) return;
      const colors = ["#0E7A54", "#1570EF", "#D99E1F", "#D92D20", "#7A5AF8", "#DC6803"];
      let rendered: React.ReactElement;
      if (def.type === "pie") {
        const pieData = (series[0]?.values ?? []).map((v, i) => ({ name: labels[i] ?? String(i), value: v }));
        rendered = (
          <R.PieChart width={340} height={190}>
            <R.Pie data={pieData} dataKey="value" nameKey="name" outerRadius={68} label={false}>
              {pieData.map((_, i) => <R.Cell key={i} fill={colors[i % colors.length]} />)}
            </R.Pie>
            <R.Tooltip />
          </R.PieChart>
        );
      } else {
        const data = labels.map((l, i) => {
          const row: Record<string, string | number> = { label: l };
          series.forEach((s) => { row[s.name] = s.values[i] ?? 0; });
          return row;
        });
        rendered = (
          <R.ComposedChart width={340} height={190} data={data}>
            <R.CartesianGrid strokeDasharray="3 3" stroke="#e2e8e4" />
            <R.XAxis dataKey="label" tick={{ fontSize: 10 }} />
            <R.YAxis tick={{ fontSize: 10 }} width={44} />
            <R.Tooltip />
            {series.map((s, i) => {
              if (def.type === "bar") return <R.Bar key={s.name} dataKey={s.name} fill={colors[i % colors.length]} radius={[3, 3, 0, 0]} />;
              if (def.type === "line") return <R.Line key={s.name} type="monotone" dataKey={s.name} stroke={colors[i % colors.length]} strokeWidth={2} dot={false} />;
              return <R.Area key={s.name} type="monotone" dataKey={s.name} stroke={colors[i % colors.length]} fill={colors[i % colors.length]} fillOpacity={0.16} />;
            })}
          </R.ComposedChart>
        );
      }
      setEl(rendered);
    });
    return () => { alive = false; };
  }, [def, labels, series]);
  return el ? <div>{el}</div> : <div className="skeleton h-[190px] w-full" />;
}

/* ══════════ SheetGrid ══════════ */
interface GridProps {
  wb: Workbook;
  sheetIdx: number;
  sheet: SheetData;
  engine: SheetEngine;
  sel: Range;
  setSel: (r: Range) => void;
  editing: Editing | null;
  setEditing: (e: Editing | null) => void;
  commitEdit: (v: string, move?: "down" | "right" | "none") => void;
  display: (r: number, c: number) => string;
  gridRef: React.RefObject<HTMLDivElement | null>;
  onUndo: () => void;
  onRedo: () => void;
  onCopy: (cut?: boolean) => void;
  onPaste: () => void;
  onContext: (x: number, y: number) => void;
  bump: () => void;
  scheduleSave: () => void;
  pushUndo: () => void;
}

function SheetGrid(props: GridProps) {
  const { sheet, sel, setSel, editing, setEditing, commitEdit, display, engine } = props;
  const [scroll, setScroll] = useState({ top: 0, left: 0 });
  const [vp, setVp] = useState({ w: 900, h: 520 });
  const dragState = useRef<null | { mode: "sel" | "rowsize" | "colsize" | "fill"; anchor: { r: number; c: number }; startSize?: number; startPos?: number; idx?: number }>(null);
  const fillStart = useRef<{ x: number; y: number } | null>(null);

  const rowOff = useMemo(() => {
    const arr: number[] = [0];
    for (let r = 0; r < sheet.rows; r++) arr.push(arr[r] + rowHeight(sheet, r));
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.rows, sheet.rowH, props.bump]);

  const colOff = useMemo(() => {
    const arr: number[] = [0];
    for (let c = 0; c < sheet.cols; c++) arr.push(arr[c] + colWidth(sheet, c));
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.cols, sheet.colW, props.bump]);

  const findIdx = (arr: number[], px: number): number => {
    let lo = 0, hi = arr.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (arr[mid] <= px) lo = mid; else hi = mid - 1;
    }
    return lo;
  };

  const totalH = rowOff[sheet.rows];
  const totalW = colOff[sheet.cols];
  const nSel = normalizeRange(sel);

  const rStart = Math.max(sheet.frozen.r, findIdx(rowOff, scroll.top) - 4);
  const rEnd = Math.min(sheet.rows - 1, findIdx(rowOff, scroll.top + vp.h) + 8);
  const cStart = Math.max(sheet.frozen.c, findIdx(colOff, scroll.left) - 2);
  const cEnd = Math.min(sheet.cols - 1, findIdx(colOff, scroll.left + vp.w) + 5);

  const hiddenRows = useMemo(() => {
    if (!sheet.filter) return new Set<number>();
    const allowed = new Set(sheet.filter.allowed);
    const hidden = new Set<number>();
    for (let r = 0; r < sheet.rows; r++) {
      if (!allowed.has(props.display(r, sheet.filter.col))) hidden.add(r);
    }
    return hidden;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet.filter, sheet.rows]);

  useEffect(() => {
    const el = props.gridRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setVp({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setVp({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [props.gridRef]);

  const onScroll = () => {
    const el = props.gridRef.current;
    if (!el) return;
    setScroll({ top: el.scrollTop, left: el.scrollLeft });
  };

  const cellLayers = useCallback((r: number, c: number) => {
    const cell = sheet.cells[cellKey(r, c)];
    const st = cell?.s !== undefined ? sheet.styles[cell.s] : undefined;
    let cf: CellStyle | undefined;
    for (const rule of sheet.condFmt) {
      if (!rule.enabled) continue;
      const rg = parseRange(rule.range);
      if (!rg || r < rg.r1 || r > rg.r2 || c < rg.c1 || c > rg.c2) continue;
      const v = display(r, c);
      const numV = parseFloat(v.replace(/,/g, ""));
      const ruleNum = parseFloat(rule.value);
      let hit = false;
      switch (rule.op) {
        case ">": hit = !Number.isNaN(numV) && !Number.isNaN(ruleNum) && numV > ruleNum; break;
        case "<": hit = !Number.isNaN(numV) && !Number.isNaN(ruleNum) && numV < ruleNum; break;
        case ">=": hit = !Number.isNaN(numV) && !Number.isNaN(ruleNum) && numV >= ruleNum; break;
        case "<=": hit = !Number.isNaN(numV) && !Number.isNaN(ruleNum) && numV <= ruleNum; break;
        case "=": hit = v === rule.value || (!Number.isNaN(numV) && !Number.isNaN(ruleNum) && numV === ruleNum); break;
        case "!=": hit = v !== rule.value; break;
        case "contains": hit = v.toLowerCase().includes(rule.value.toLowerCase()); break;
        case "notContains": hit = !v.toLowerCase().includes(rule.value.toLowerCase()); break;
      }
      if (hit) cf = { bg: rule.bg, color: rule.color, b: rule.bold };
    }
    return { st, cf };
  }, [sheet, display]);

  const renderCell = (r: number, c: number) => {
    if (hiddenRows.has(r)) return null;
    const m = mergeAt(sheet, r, c);
    const isAnchor = m ? m.r1 === r && m.c1 === c : true;
    if (!isAnchor) return null;
    const wRaw = m ? colOff[m.c2 + 1] - colOff[m.c1] : colWidth(sheet, c);
    const hRaw = m ? rowOff[m.r2 + 1] - rowOff[m.r1] : rowHeight(sheet, r);
    const w = Number.isFinite(wRaw) ? wRaw : colWidth(sheet, c);
    const h = Number.isFinite(hRaw) ? hRaw : rowHeight(sheet, r);
    const x = colOff[c];
    const y = rowOff[r];
    const { st, cf } = cellLayers(r, c);
    const v = display(r, c);
    const isEditingHere = editing && editing.r === r && editing.c === c;
    const raw = sheet.cells[cellKey(r, c)]?.v;
    const numAlign = typeof raw === "number" || (typeof raw === "string" && raw.startsWith("=") && v !== "" && !Number.isNaN(Number(v.replace(/,/g, "")))) ? "right" : undefined;
    return (
      <div
        key={`cell-${r}-${c}`}
        className="absolute flex items-center overflow-hidden"
        style={{
          left: x, top: y, width: w, height: h,
          background: cf?.bg ?? st?.bg ?? "#fff",
          color: cf?.color ?? st?.color ?? "#1a1a1a",
          fontWeight: cf?.b || st?.b ? 700 : 400,
          fontStyle: st?.i ? "italic" : undefined,
          textDecoration: st?.u ? "underline" : st?.s ? "line-through" : undefined,
          justifyContent: st?.align === "center" ? "center" : st?.align === "right" || numAlign === "right" ? "flex-end" : "flex-start",
          whiteSpace: st?.wrap ? "pre-wrap" : "nowrap",
          fontFamily: st?.fontFamily,
          fontSize: st?.fontSize,
          borderLeft: st?.border?.l ?? undefined,
          borderRight: st?.border?.r ?? undefined,
          borderTop: st?.border?.t ?? undefined,
          borderBottom: st?.border?.b ?? undefined,
          boxShadow: "inset -1px -1px 0 #e6ece8",
          paddingLeft: 6, paddingRight: 6, fontSize2: undefined,
        } as React.CSSProperties}
        onMouseDown={(e) => {
          if (editing && !(editing.r === r && editing.c === c)) commitEdit(editing.value, "none");
          if (e.shiftKey) setSel({ r1: nSel.r1, c1: nSel.c1, r2: r, c2: c });
          else { setSel({ r1: r, c1: c, r2: r, c2: c }); dragState.current = { mode: "sel", anchor: { r, c } }; }
          props.gridRef.current?.focus();
        }}
        onMouseMove={() => {
          const d = dragState.current;
          if (d?.mode === "sel") setSel({ r1: d.anchor.r, c1: d.anchor.c, r2: r, c2: c });
        }}
        onDoubleClick={() => setEditing({ r, c, value: String(sheet.cells[cellKey(r, c)]?.v ?? "") })}
        onContextMenu={(e) => {
          e.preventDefault();
          if (!(r >= nSel.r1 && r <= nSel.r2 && c >= nSel.c1 && c <= nSel.c2)) setSel({ r1: r, c1: c, r2: r, c2: c });
          props.onContext(e.clientX, e.clientY);
        }}
      >
        <span className="truncate">{isEditingHere ? null : v}</span>
      </div>
    );
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editing) return;
    const n = normalizeRange(sel);
    const clampR = (r: number) => Math.max(0, Math.min(sheet.rows - 1, r));
    const clampC = (c: number) => Math.max(0, Math.min(sheet.cols - 1, c));
    const move = (dr: number, dc: number, extend = false) => {
      e.preventDefault();
      if (extend) setSel({ r1: n.r1, c1: n.c1, r2: clampR(n.r2 + dr), c2: clampC(n.c2 + dc) });
      else setSel({ r1: clampR(n.r1 + dr), c1: clampC(n.c1 + dc), r2: clampR(n.r1 + dr), c2: clampC(n.c1 + dc) });
    };
    const jumpEdge = (dr: number, dc: number) => {
      e.preventDefault();
      let r = clampR(n.r1 + dr);
      let c = clampC(n.c1 + dc);
      let guard = 0;
      while (guard++ < 2000 && display(r, c) === "" && (r !== (dr > 0 ? sheet.rows - 1 : 0) || c !== (dc > 0 ? sheet.cols - 1 : 0))) {
        const nr = clampR(r + dr), nc = clampC(c + dc);
        if (nr === r && nc === c) break;
        r = nr; c = nc;
      }
      setSel({ r1: r, c1: c, r2: r, c2: c });
    };
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === "c") { e.preventDefault(); props.onCopy(false); return; }
      if (k === "x") { e.preventDefault(); props.onCopy(true); return; }
      if (k === "v") { e.preventDefault(); props.onPaste(); return; }
      if (k === "z") { e.preventDefault(); props.onUndo(); return; }
      if (k === "y") { e.preventDefault(); props.onRedo(); return; }
      if (e.key === "ArrowDown") { jumpEdge(1, 0); return; }
      if (e.key === "ArrowUp") { jumpEdge(-1, 0); return; }
      if (e.key === "ArrowRight") { jumpEdge(0, 1); return; }
      if (e.key === "ArrowLeft") { jumpEdge(0, -1); return; }
      return;
    }
    switch (e.key) {
      case "ArrowDown": move(1, 0, e.shiftKey); return;
      case "ArrowUp": move(-1, 0, e.shiftKey); return;
      case "ArrowRight": move(0, 1, e.shiftKey); return;
      case "ArrowLeft": move(0, -1, e.shiftKey); return;
      case "PageDown": move(20, 0, e.shiftKey); return;
      case "PageUp": move(-20, 0, e.shiftKey); return;
      case "Home": e.preventDefault(); setSel({ r1: n.r1, c1: 0, r2: n.r1, c2: 0 }); return;
      case "Enter": case "F2":
        e.preventDefault();
        setEditing({ r: n.r1, c: n.c1, value: String(sheet.cells[cellKey(n.r1, n.c1)]?.v ?? "") });
        return;
      case "Delete":
      case "Backspace": {
        e.preventDefault();
        props.pushUndo();
        for (let r = n.r1; r <= n.r2; r++) for (let c = n.c1; c <= n.c2; c++) {
          engine.setCell(props.sheetIdx, r, c, null);
          delete sheet.cells[cellKey(r, c)];
        }
        props.bump(); props.scheduleSave();
        return;
      }
      case "Escape": setEditing(null); return;
      default:
        if (e.key.length === 1 && !e.altKey) {
          e.preventDefault();
          setEditing({ r: n.r1, c: n.c1, value: e.key });
        }
    }
  };

  /* global drag handlers: resizing + fill */
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const d = dragState.current;
      if (!d) return;
      if (d.mode === "rowsize" && d.startSize !== undefined && d.startPos !== undefined) {
        sheet.rowH[d.idx!] = Math.max(16, Math.round(d.startSize + e.clientY - d.startPos));
        props.bump();
      } else if (d.mode === "colsize" && d.startSize !== undefined && d.startPos !== undefined) {
        sheet.colW[d.idx!] = Math.max(30, Math.round(d.startSize + e.clientX - d.startPos));
        props.bump();
      }
    };
    const onUp = (e: MouseEvent) => {
      const d = dragState.current;
      if (d?.mode === "rowsize" || d?.mode === "colsize") props.scheduleSave();
      if (d?.mode === "fill" && fillStart.current) {
        const dx = e.clientX - fillStart.current.x;
        const dy = e.clientY - fillStart.current.y;
        const n = normalizeRange(props.sel);
        const eng = props.engine;
        if (dy > 24) {
          const srcH = n.r2 - n.r1 + 1;
          const copies = Math.floor(dy / (rowHeight(sheet, n.r1) * srcH));
          for (let k = 1; k <= copies; k++) {
            const dstR = n.r1 + k * srcH;
            if (dstR + srcH - 1 >= sheet.rows) break;
            eng.copyRange(props.sheetIdx, n, props.sheetIdx, dstR, n.c1);
            // copy styles
            for (let r = 0; r < srcH; r++) for (let c = n.c1; c <= n.c2; c++) {
              const sid = sheet.cells[cellKey(n.r1 + r, c)]?.s;
              const dstKey = cellKey(dstR + r, c);
              if (sid !== undefined) sheet.cells[dstKey] = { ...(sheet.cells[dstKey] ?? {}), s: sid };
            }
          }
          props.bump(); props.scheduleSave();
        } else if (dx > 24) {
          const srcW = n.c2 - n.c1 + 1;
          const copies = Math.floor(dx / (colWidth(sheet, n.c1) * srcW));
          for (let k = 1; k <= copies; k++) {
            const dstC = n.c1 + k * srcW;
            if (dstC + srcW - 1 >= sheet.cols) break;
            eng.copyRange(props.sheetIdx, n, props.sheetIdx, n.r1, dstC);
            for (let r = n.r1; r <= n.r2; r++) for (let c = 0; c < srcW; c++) {
              const sid = sheet.cells[cellKey(r, n.c1 + c)]?.s;
              const dstKey = cellKey(r, dstC + c);
              if (sid !== undefined) sheet.cells[dstKey] = { ...(sheet.cells[dstKey] ?? {}), s: sid };
            }
          }
          props.bump(); props.scheduleSave();
        }
      }
      dragState.current = null;
      fillStart.current = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, props]);

  const frozenH = sheet.frozen.r > 0 ? rowOff[sheet.frozen.r] : 0;
  const frozenW = sheet.frozen.c > 0 ? colOff[sheet.frozen.c] : 0;

  const visibleCols: number[] = [];
  for (let c = cStart; c <= cEnd; c++) visibleCols.push(c);
  const visibleRows: number[] = [];
  for (let r = rStart; r <= rEnd; r++) if (!hiddenRows.has(r)) visibleRows.push(r);

  return (
    <div className="relative min-h-0 flex-1" style={{ background: "#f6f8f7" }}>
      {/* scroll area */}
      <div
        ref={props.gridRef}
        tabIndex={0}
        className="absolute overflow-auto outline-none"
        style={{ left: ROWNUM_W, top: HEADER_H, right: 0, bottom: 0 }}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
      >
        <div className="relative" style={{ width: totalW, height: totalH + 120 }}>
          <div className="absolute" style={{ left: 0, top: 0 }}>
            {visibleRows.map((r) => visibleCols.map((c) => renderCell(r, c)))}
          </div>
          {/* selection overlay (scrolls with content) */}
          <div
            className="sheet-selection pointer-events-none"
            style={{
              left: colOff[nSel.c1] - 1,
              top: rowOff[nSel.r1] - 1,
              width: colOff[Math.min(nSel.c2 + 1, sheet.cols)] - colOff[nSel.c1] + 1,
              height: rowOff[Math.min(nSel.r2 + 1, sheet.rows)] - rowOff[nSel.r1] + 1,
            }}
          />
          <div
            className="fill-handle"
            style={{ left: colOff[Math.min(nSel.c2 + 1, sheet.cols)] - 5, top: rowOff[Math.min(nSel.r2 + 1, sheet.rows)] - 5 }}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              dragState.current = { mode: "fill", anchor: { r: nSel.r1, c: nSel.c1 } };
              fillStart.current = { x: e.clientX, y: e.clientY };
            }}
            title="Drag to fill/copy cells"
          />
          {/* editing input */}
          {editing && (
            <input
              className="cell-input px-1.5 text-[12.5px]"
              style={{
                left: colOff[editing.c] - 1, top: rowOff[editing.r] - 1,
                width: Math.max(colWidth(sheet, editing.c) + 2, 100), height: rowHeight(sheet, editing.r) + 2,
                direction: /[\u0600-\u06FF]/.test(editing.value) ? "rtl" : "ltr",
              }}
              value={editing.value}
              autoFocus
              onChange={(e) => setEditing({ ...editing, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); commitEdit((e.target as HTMLInputElement).value, "down"); }
                else if (e.key === "Tab") { e.preventDefault(); commitEdit((e.target as HTMLInputElement).value, "right"); }
                else if (e.key === "Escape") { setEditing(null); props.gridRef.current?.focus(); }
                e.stopPropagation();
              }}
              onBlur={() => { if (editing) commitEdit(editing.value, "none"); }}
            />
          )}
        </div>
      </div>

      {/* ── pinned layers ── */}
      {/* column headers */}
      <div className="pointer-events-none absolute left-0 top-0 z-30 flex" style={{ right: 0, height: HEADER_H }}>
        <div className="pointer-events-auto z-40 flex items-center justify-center border-b border-r" style={{ width: ROWNUM_W, height: HEADER_H, background: "var(--surface-2)" }}>
          <input
            type="checkbox" className="h-3 w-3" title="Select all"
            checked={nSel.r1 === 0 && nSel.c1 === 0 && nSel.r2 >= sheet.rows - 1}
            onChange={() => setSel({ r1: 0, c1: 0, r2: sheet.rows - 1, c2: sheet.cols - 1 })}
          />
        </div>
        <div className="pointer-events-auto flex-1 overflow-hidden border-b" style={{ background: "var(--surface-2)" }}>
          <div className="flex" style={{ transform: `translateX(${-scroll.left}px)`, width: totalW }}>
            {visibleCols.map((c) => (
              <div
                key={c}
                className={cx("relative flex shrink-0 items-center justify-center border-r text-[11px] font-semibold", c >= nSel.c1 && c <= nSel.c2 ? "bg-brandsoft text-brand" : "text-ink2")}
                style={{ width: colWidth(sheet, c), height: HEADER_H }}
                onMouseDown={(e) => {
                  if (e.shiftKey) setSel({ r1: 0, c1: Math.min(nSel.c1, c), r2: sheet.rows - 1, c2: Math.max(nSel.c2, c) });
                  else setSel({ r1: 0, c1: c, r2: sheet.rows - 1, c2: c });
                  props.gridRef.current?.focus();
                }}
                onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); props.onContext(e.clientX, e.clientY); }}
                title="Click: select column • right-click: menu"
              >
                {colName(c)}
                <span
                  className="absolute -right-[3px] top-0 z-10 h-full w-[7px] cursor-col-resize"
                  onMouseDown={(e) => { e.stopPropagation(); dragState.current = { mode: "colsize", anchor: { r: 0, c }, startSize: colWidth(sheet, c), startPos: e.clientX, idx: c }; }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* row numbers */}
      <div className="pointer-events-none absolute bottom-0 left-0 z-30" style={{ top: HEADER_H, width: ROWNUM_W }}>
        <div className="pointer-events-auto h-full overflow-hidden border-r" style={{ background: "var(--surface-2)" }}>
          <div className="flex flex-col" style={{ transform: `translateY(${-scroll.top}px)`, height: totalH }}>
            {visibleRows.map((r) => (
              <div
                key={r}
                className={cx("relative flex shrink-0 items-center justify-center border-b text-[10.5px] font-medium", r >= nSel.r1 && r <= nSel.r2 ? "bg-brandsoft text-brand" : "text-ink3")}
                style={{ height: rowHeight(sheet, r), width: ROWNUM_W }}
                onMouseDown={(e) => {
                  if (e.shiftKey) setSel({ r1: Math.min(nSel.r1, r), c1: 0, r2: Math.max(nSel.r2, r), c2: sheet.cols - 1 });
                  else setSel({ r1: r, c1: 0, r2: r, c2: sheet.cols - 1 });
                  props.gridRef.current?.focus();
                }}
              >
                {r + 1}
                <span
                  className="absolute -bottom-[2px] left-0 z-10 h-[7px] w-full cursor-row-resize"
                  onMouseDown={(e) => { e.stopPropagation(); dragState.current = { mode: "rowsize", anchor: { r, c: 0 }, startSize: rowHeight(sheet, r), startPos: e.clientY, idx: r }; }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* frozen rows */}
      {sheet.frozen.r > 0 && (
        <div className="pointer-events-none absolute z-20 overflow-hidden" style={{ left: ROWNUM_W, top: HEADER_H, right: 0, height: frozenH, boxShadow: "0 2px 6px rgba(0,0,0,0.09)" }}>
          <div className="relative" style={{ width: totalW, height: frozenH, transform: `translateX(${-scroll.left}px)` }}>
            {(() => {
              const out: React.ReactNode[] = [];
              for (let r = 0; r < sheet.frozen.r; r++) {
                if (hiddenRows.has(r)) continue;
                for (const c of visibleCols) { const node = renderCell(r, c); if (node) out.push(node); }
              }
              return out;
            })()}
          </div>
        </div>
      )}
      {/* frozen cols */}
      {sheet.frozen.c > 0 && (
        <div className="pointer-events-none absolute z-20 overflow-hidden" style={{ left: ROWNUM_W, top: HEADER_H, width: frozenW, bottom: 0, boxShadow: "2px 0 6px rgba(0,0,0,0.09)" }}>
          <div className="relative" style={{ width: frozenW, height: totalH, transform: `translateY(${-scroll.top}px)` }}>
            {(() => {
              const out: React.ReactNode[] = [];
              for (const r of visibleRows) {
                for (let c = 0; c < sheet.frozen.c; c++) { const node = renderCell(r, c); if (node) out.push(node); }
              }
              return out;
            })()}
          </div>
        </div>
      )}
      {/* frozen corner */}
      {sheet.frozen.r > 0 && sheet.frozen.c > 0 && (
        <div className="absolute z-[26] overflow-hidden" style={{ left: ROWNUM_W, top: HEADER_H, width: frozenW, height: frozenH }}>
          <div className="relative" style={{ width: frozenW, height: frozenH }}>
            {(() => {
              const out: React.ReactNode[] = [];
              for (let r = 0; r < sheet.frozen.r; r++) {
                if (hiddenRows.has(r)) continue;
                for (let c = 0; c < sheet.frozen.c; c++) { const node = renderCell(r, c); if (node) out.push(node); }
              }
              return out;
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
