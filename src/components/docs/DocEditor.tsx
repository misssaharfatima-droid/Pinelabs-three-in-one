"use client";
/* PINELABS Word Processor — WYSIWYG page editor with full Urdu/RTL support */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Undo2, Redo2, Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight,
  AlignJustify, List, ListOrdered, IndentIncrease, IndentDecrease, ChevronDown, Image as ImageIcon,
  Link2, Minus, ScissorsSquare, Table2, FileDown, Printer, Search, Keyboard, Languages, Type,
  FileText, Settings2, PanelTop, History, Sparkles, Loader2, Check, RotateCcw, Eraser, Ruler,
  ArrowLeftRight, Palette, Highlighter, X, Baseline, Save,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getFile, saveFile, snapshotVersion, listVersions, restoreVersion } from "@/lib/store";
import { ALL_FONTS, FONT_SIZES, cssToLabel } from "@/lib/fonts";
import { insertAtCaret, toUrduDigits, hasArabicScript, transliterate } from "@/lib/urdu";
import { downloadDocx } from "@/lib/docx-export";
import { exportDocPdf, printDoc } from "@/lib/pdf-export";
import { exportTxt, exportHtml, exportRtf, exportOdt } from "@/lib/misc-exports";
import { useToast } from "@/lib/toast";
import { Modal, Dropdown, EmptyState, ProgressBar, Spinner, Tip } from "@/components/ui/bits";
import { UrduKeyboard } from "./UrduKeyboard";
import { FindReplace } from "./FindReplace";
import { cx, formatBytes, imageFileToDataUrl } from "@/lib/utils";
import { useRouter } from "next/navigation";
import type { DocState } from "@/lib/types";
import { PAGE_SIZES, PX_PER_MM, paperMetrics, computePageBreaks, ensureFontsReady } from "@/lib/paginate";

type SaveState = "saved" | "saving" | "dirty";
interface VersionRow { id: string; label: string; createdAt: number }

export default function DocEditor({ fileId }: { fileId: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const { push } = useToast();

  const [doc, setDoc] = useState<DocState | null>(null);
  const [name, setName] = useState("Untitled document");
  const [notFound, setNotFound] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [zoom, setZoom] = useState(1);
  const [urduMode, setUrduMode] = useState(false);
  const [phonetic, setPhonetic] = useState(true);
  const [kbOpen, setKbOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [pageSetupOpen, setPageSetupOpen] = useState(false);
  const [hfOpen, setHfOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);
  const [stats, setStats] = useState({ words: 0, chars: 0, pages: 1 });
  const [pageBreaks, setPageBreaks] = useState<number[]>([]); // content-relative offsets, real pagination
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [tableGrid, setTableGrid] = useState<{ r: number; c: number } | null>(null);

  const flowRef = useRef<HTMLDivElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const docRef = useRef<DocState | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phoneticBuf = useRef("");
  const phoneticOut = useRef(0);
  const dirtyRef = useRef(false);
  const fileRef = useRef<{ name: string; content: DocState } | null>(null);
  const imageInput = useRef<HTMLInputElement | null>(null);
  const zoomWrap = useRef<HTMLDivElement | null>(null);

  /* ── load ── */
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!user) return;
      const rec = await getFile(fileId);
      if (!alive) return;
      if (!rec || rec.kind !== "doc") { setNotFound(true); return; }
      const d = rec.content as DocState;
      fileRef.current = { name: rec.name, content: d };
      setDoc(d);
      setName(rec.name);
      setUrduMode(d.settings.defaultDir === "rtl");
    })();
    return () => { alive = false; flushSave(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId, user]);

  useEffect(() => { docRef.current = doc; }, [doc]);

  /* set editor html once mounted */
  useEffect(() => {
    if (doc && flowRef.current && !flowRef.current.innerHTML) {
      flowRef.current.innerHTML = doc.html || "<p><br></p>";
      setTimeout(measure, 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc !== null]);

  /* Real, line-safe pagination — the SAME engine used by PDF export and
     print, so what you see between guides is exactly a printed page. */
  const measure = useCallback(() => {
    const flow = flowRef.current;
    const d = docRef.current;
    if (!flow || !d) return;
    const m = paperMetrics(d.settings);
    const breaks = computePageBreaks(flow, m, zoom);
    const text = (flow.textContent ?? "").trim();
    const words = text ? text.split(/\s+/).length : 0;
    setStats({ words, chars: text.length, pages: Math.max(1, breaks.length - 1) });
    setPageBreaks(breaks);
    // wrapper height for zoom
    if (zoomWrap.current && paperRef.current) {
      zoomWrap.current.style.height = `${paperRef.current.offsetHeight * zoom}px`;
    }
  }, [zoom]);

  /* remeasure once webfonts are ready (Nastaliq metrics change line heights) */
  useEffect(() => {
    let alive = true;
    ensureFontsReady().then(() => { if (alive) measure(); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc !== null]);

  useEffect(() => {
    const ro = new ResizeObserver(() => measure());
    if (flowRef.current) ro.observe(flowRef.current);
    return () => ro.disconnect();
  }, [measure, doc !== null]);

  /* ── autosave ── */
  const flushSave = useCallback(async () => {
    const flow = flowRef.current;
    const d = docRef.current;
    const meta = fileRef.current;
    if (!flow || !d || !meta || !user) return;
    const next: DocState = { ...d, html: flow.innerHTML };
    dirtyRef.current = false;
    setSaveState("saving");
    try {
      await saveFile(fileId, next);
      fileRef.current = { name: meta.name, content: next };
      setSaveState("saved");
    } catch {
      setSaveState("dirty");
    }
  }, [fileId, user]);

  const scheduleSave = useCallback(() => {
    dirtyRef.current = true;
    setSaveState("dirty");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flushSave, 900);
  }, [flushSave]);

  /* periodic version snapshots */
  useEffect(() => {
    const iv = setInterval(async () => {
      const flow = flowRef.current;
      const d = docRef.current;
      if (flow && d && dirtyRef.current && user) {
        const next = { ...d, html: flow.innerHTML };
        await saveFile(fileId, next);
        await snapshotVersion({ id: fileId, owner: user.id, kind: "doc", name, content: next } as never, "Autosave snapshot");
        dirtyRef.current = false;
      }
    }, 5 * 60 * 1000);
    return () => clearInterval(iv);
  }, [fileId, name, user]);

  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => { if (dirtyRef.current) { e.preventDefault(); flushSave(); } };
    window.addEventListener("beforeunload", onBefore);
    return () => window.removeEventListener("beforeunload", onBefore);
  }, [flushSave]);

  /* ── editor command helpers ── */
  const exec = (cmd: string, value?: string) => {
    flowRef.current?.focus();
    document.execCommand(cmd, false, value);
    scheduleSave();
    setTimeout(measure, 50);
  };

  const blockStyle = (block: string) => {
    exec("formatBlock", block === "p" ? "<p>" : `<${block}>`);
  };

  const currentBlocks = (): HTMLElement[] => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !flowRef.current) return [];
    const out: HTMLElement[] = [];
    let node: Node | null = sel.getRangeAt(0).startContainer;
    while (node && node !== flowRef.current) {
      if (node.nodeType === 1) {
        const el = node as HTMLElement;
        if (/^(P|H[1-6]|DIV|LI|BLOCKQUOTE)$/.test(el.tagName)) out.push(el);
      }
      node = node.parentNode;
    }
    return out;
  };

  const setParaDir = (dir: "rtl" | "ltr") => {
    const blocks = currentBlocks();
    if (blocks.length === 0) {
      // no selection: apply to whole flow default
      if (docRef.current) {
        const next = { ...docRef.current, settings: { ...docRef.current.settings, defaultDir: dir } };
        setDoc(next); docRef.current = next;
        scheduleSave();
      }
      return;
    }
    for (const b of blocks) {
      if (dir === "rtl") b.setAttribute("dir", "rtl"); else b.removeAttribute("dir");
    }
    scheduleSave();
  };

  const setParaFont = (css: string) => {
    exec("fontName", css.split(",")[0].replace(/['"]/g, "").trim());
    // fontName sets <font face>; convert to inline style with full stack
    flowRef.current?.querySelectorAll("font[face]").forEach((f) => {
      const def = ALL_FONTS.find((x) => x.css.split(",")[0].replace(/['"]/g, "") === f.getAttribute("face"));
      const span = document.createElement("span");
      span.style.fontFamily = def ? def.css : `'${f.getAttribute("face")}', sans-serif`;
      span.innerHTML = f.innerHTML;
      f.replaceWith(span);
    });
    scheduleSave();
  };

  /* ── Urdu phonetic keyboard ── */
  const onPhoneticKey = (e: React.KeyboardEvent<HTMLDivElement>): boolean => {
    if (!phonetic || e.ctrlKey || e.metaKey || e.altKey) return false;
    const key = e.key;
    if (key.length !== 1) return false;
    if (!/[a-z,;?.]/i.test(key)) {
      // word terminator: space, enter, punctuation not in map
      if (phoneticBuf.current) {
        phoneticBuf.current = "";
        phoneticOut.current = 0;
      }
      return false;
    }
    e.preventDefault();
    const buf = phoneticBuf.current + key;
    const { out, pending } = transliterate(buf);
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const node = range.startContainer;
      if (node.nodeType === Node.TEXT_NODE && range.collapsed) {
        const textNode = node as Text;
        const pos = range.startOffset;
        const before = textNode.data.slice(0, Math.max(0, pos - phoneticOut.current));
        const after = textNode.data.slice(pos);
        textNode.data = before + out + pending + after;
        const caret = before.length + out.length + pending.length;
        const newRange = document.createRange();
        newRange.setStart(textNode, caret);
        newRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(newRange);
        phoneticBuf.current = buf; // keep the full latin buffer for the next keystroke
        phoneticOut.current = out.length + pending.length;
        scheduleSave();
        setTimeout(measure, 30);
        return true;
      }
    }
    // fallback: plain insert
    insertAtCaret(out + pending);
    phoneticBuf.current = buf;
    phoneticOut.current = out.length + pending.length;
    scheduleSave();
    return true;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (onPhoneticKey(e)) return;
    if (e.key === "Backspace" || e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === " " || e.key === "Enter") {
      if (e.key === "Backspace" && phoneticBuf.current) {
        phoneticBuf.current = phoneticBuf.current.slice(0, -1);
        phoneticOut.current = Math.max(0, phoneticOut.current - 1);
      }
      if (e.key === " " || e.key === "Enter") { phoneticBuf.current = ""; phoneticOut.current = 0; }
    }
    // Tab inserts indent in lists or space in text
    if (e.key === "Tab") {
      e.preventDefault();
      exec(e.shiftKey ? "outdent" : "indent");
    }
  };

  /* paste: support images & clean html */
  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (items) {
      for (const it of items) {
        if (it.type.startsWith("image/")) {
          e.preventDefault();
          const file = it.getAsFile();
          if (file) {
            imageFileToDataUrl(file).then((url) => {
              exec("insertHTML", `<img src="${url}" alt="pasted image">`);
              scheduleSave();
            });
          }
          return;
        }
      }
    }
    // strip office junk styles
    const html = e.clipboardData?.getData("text/html");
    if (html) {
      e.preventDefault();
      const clean = html
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/ (class|id|data-[\w-]+)="[^"]*"/g, "")
        .replace(/ style="[^"]*(mso|font-weight: normal)[^"]*"/gi, "");
      exec("insertHTML", clean);
    }
  };

  const onInput = () => {
    scheduleSave();
    setTimeout(measure, 60);
  };

  /* ── table ops ── */
  const nearestTable = (): HTMLTableElement | null => {
    let node: Node | null = window.getSelection()?.getRangeAt(0)?.startContainer ?? null;
    while (node) {
      if (node.nodeType === 1 && (node as HTMLElement).tagName === "TABLE") return node as HTMLTableElement;
      node = node.parentNode;
    }
    return null;
  };

  const tableOp = (op: string) => {
    const t = nearestTable();
    if (!t) { push("warn", "Click inside a table first"); return; }
    const sel = window.getSelection()!;
    const cell = (sel.anchorNode?.nodeType === 1 ? (sel.anchorNode as HTMLElement).closest("td,th") : sel.anchorNode?.parentElement?.closest("td,th")) as HTMLTableCellElement | null;
    const rowIdx = cell?.closest("tr") ? Array.from(t.rows).indexOf(cell.closest("tr") as HTMLTableRowElement) : 0;
    const colIdx = cell ? cell.cellIndex : 0;
    const createCell = () => { const td = t.rows[0].insertCell(-1); td.innerHTML = "<br>"; return td; };
    if (op === "rowAbove") {
      const tr = t.insertRow(rowIdx);
      for (let i = 0; i < t.rows[rowIdx + 1].cells.length; i++) { const td = tr.insertCell(-1); td.innerHTML = "<br>"; }
    } else if (op === "rowBelow") {
      const tr = t.insertRow(rowIdx + 1);
      for (let i = 0; i < t.rows[rowIdx - 1].cells.length; i++) { const td = tr.insertCell(-1); td.innerHTML = "<br>"; }
    } else if (op === "colLeft") {
      for (const tr of Array.from(t.rows)) tr.insertBefore(createCellFor(tr, colIdx), tr.cells[colIdx]);
    } else if (op === "colRight") {
      for (const tr of Array.from(t.rows)) {
        const ref = tr.cells[colIdx + 1] ?? null;
        tr.insertBefore(createCellFor(tr, colIdx), ref);
      }
    } else if (op === "delRow") {
      if (t.rows.length > 1) t.deleteRow(rowIdx); else t.remove();
    } else if (op === "delCol") {
      if (t.rows[0].cells.length > 1) for (const tr of Array.from(t.rows)) tr.deleteCell(colIdx); else t.remove();
    } else if (op === "delTable") {
      t.remove();
    }
    scheduleSave(); setTimeout(measure, 40);
    function createCellFor(tr: HTMLTableRowElement, _i: number) { void _i; const td = document.createElement("td"); td.innerHTML = "<br>"; void tr; return td; }
  };

  /* ── exports ── */
  const currentDoc = (): DocState => {
    const d = docRef.current!;
    return { ...d, html: flowRef.current?.innerHTML ?? d.html };
  };

  const doExport = async (fmt: string) => {
    setExportOpen(false);
    const d = currentDoc();
    try {
      if (fmt === "docx") { setProgress({ pct: 10, label: "Building DOCX" }); await downloadDocx(d, name); push("success", "DOCX downloaded", "Fonts & RTL formatting preserved."); }
      else if (fmt === "pdf") { await exportDocPdf(d, name, (p, l) => setProgress({ pct: p, label: l })); push("success", "PDF downloaded", "Layout, Urdu ligatures & page furniture preserved."); }
      else if (fmt === "html") { await exportHtml(d, name); push("success", "HTML downloaded"); }
      else if (fmt === "rtf") { exportRtf(d, name); push("success", "RTF downloaded"); }
      else if (fmt === "txt") { exportTxt(d, name); push("success", "TXT downloaded"); }
      else if (fmt === "odt") { setProgress({ pct: 30, label: "Building ODT" }); await exportOdt(d, name); push("success", "ODT downloaded"); }
      else if (fmt === "print") { flushSave(); printDoc(d); }
    } catch (err) {
      push("error", "Export failed", err instanceof Error ? err.message : "Unknown error");
    } finally {
      setTimeout(() => setProgress(null), 400);
    }
  };

  /* ── AI ── */
  const [aiMode, setAiMode] = useState("proofread");
  const [aiText, setAiText] = useState("");
  const [aiResult, setAiResult] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiTarget, setAiTarget] = useState("English");
  const openAi = (mode: string) => {
    const sel = window.getSelection()?.toString() ?? "";
    setAiMode(mode);
    setAiText(sel || (flowRef.current?.textContent ?? "").slice(0, 6000));
    setAiResult("");
    setAiOpen(true);
  };
  const runAi = async () => {
    setAiBusy(true);
    try {
      const res = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: aiMode, text: aiText, target: aiTarget }) });
      const data = await res.json();
      if (!res.ok) { push("warn", "AI unavailable", data.message ?? "Not configured on this deployment."); return; }
      setAiResult(data.text);
    } finally {
      setAiBusy(false);
    }
  };

  const urduDigits = () => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) { push("info", "Select text first", "Highlight the digits you want converted to ۱۲۳."); return; }
    const text = sel.toString();
    document.execCommand("insertText", false, toUrduDigits(text));
    scheduleSave();
  };

  /* ── page setup & header/footer ── */
  const updateSettings = (patch: Partial<DocState["settings"]>) => {
    if (!docRef.current) return;
    const next = { ...docRef.current, settings: { ...docRef.current.settings, ...patch } };
    docRef.current = next;
    setDoc(next);
    scheduleSave();
    setTimeout(measure, 60);
  };

  /* ── versions ── */
  const openVersions = async () => {
    const rows = await listVersions(fileId);
    setVersions(rows.map((r) => ({ id: r.id, label: r.label, createdAt: r.createdAt })));
    setVersionsOpen(true);
  };

  /* ── render ── */
  const s = doc?.settings;
  const page = s ? PAGE_SIZES[s.paper] : PAGE_SIZES.A4;
  const landscape = s?.orientation === "landscape";
  const pw = landscape ? page.h : page.w;
  const ph = landscape ? page.w : page.h;

  /* guides sit at the REAL page boundaries (content-relative + top margin) */
  const guides = useMemo(() => {
    if (!s || pageBreaks.length < 3) return [];
    const padT = s.margins.top * PX_PER_MM;
    return pageBreaks.slice(1, -1).map((b) => padT + b);
  }, [s, pageBreaks]);

  if (notFound) {
    return <div className="flex h-full items-center justify-center px-6"><EmptyState icon={<FileText size={26} />} title="Document not found" action={<button className="btn btn-primary" onClick={() => router.push("/docs")}>Back to Documents</button>} /></div>;
  }
  if (!doc || !s) {
    return <div className="flex h-full items-center justify-center"><Loader2 className="spin text-brand" size={26} /></div>;
  }

  const saveBadge = saveState === "saved" ? <span className="flex items-center gap-1 text-[11px] text-ink3"><Check size={12} className="text-brand" /> Saved</span>
    : saveState === "saving" ? <span className="flex items-center gap-1 text-[11px] text-ink3"><Save size={12} className="text-brand" /> Saving…</span>
    : <span className="flex items-center gap-1 text-[11px] text-warn">Unsaved edits</span>;

  return (
    <div className="flex h-full flex-col" style={{ background: "var(--bg)" }}>
      {/* ══ toolbar row 1 ══ */}
      <div className="no-print flex flex-wrap items-center gap-1 border-b bg-surface px-2 py-1.5">
        <Tip label="Undo (Ctrl+Z)"><button className="icon-btn" onClick={() => exec("undo")}><Undo2 size={15} /></button></Tip>
        <Tip label="Redo (Ctrl+Y)"><button className="icon-btn" onClick={() => exec("redo")}><Redo2 size={15} /></button></Tip>
        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />

        {/* paragraph style */}
        <Dropdown width={170} button={() => <button className="btn btn-ghost !px-2.5 !py-1.5"><Type size={14} /> Style <ChevronDown size={12} /></button>}>
          {(close) => (
            <>
              {[["p", "Normal text"], ["h1", "Heading 1"], ["h2", "Heading 2"], ["h3", "Heading 3"], ["h4", "Heading 4"], ["blockquote", "Quote"]].map(([v, l]) => (
                <button key={v} className="menu-item" onClick={() => { blockStyle(v); close(); }}>
                  <span style={v === "blockquote" ? { fontStyle: "italic" } : v.startsWith("h") ? { fontWeight: 700, fontSize: v === "h1" ? 16 : v === "h2" ? 15 : 14 } : undefined}>{l}</span>
                </button>
              ))}
            </>
          )}
        </Dropdown>

        {/* font family with previews */}
        <Dropdown width={300} button={() => <button className="btn btn-ghost !px-2.5 !py-1.5 max-w-[190px]"><span className="truncate">Font</span> <ChevronDown size={12} /></button>}>
          {(close) => (
            <div className="max-h-[320px] overflow-y-auto">
              <div className="px-3 py-1 text-[10.5px] font-bold uppercase tracking-wide text-ink3">اردو / Nastaliq fonts</div>
              {ALL_FONTS.filter((f) => f.urdu).map((f) => (
                <button key={f.id} className="menu-item" onClick={() => { setParaFont(f.css); close(); }}>
                  <span style={{ fontFamily: f.css, fontSize: 17, lineHeight: "22px" }} dir="rtl">{f.sample}</span>
                  <span className="ml-auto text-[10.5px] text-ink3">{f.label}</span>
                </button>
              ))}
              <div className="menu-sep" />
              <div className="px-3 py-1 text-[10.5px] font-bold uppercase tracking-wide text-ink3">English fonts</div>
              {ALL_FONTS.filter((f) => !f.urdu).map((f) => (
                <button key={f.id} className="menu-item" onClick={() => { setParaFont(f.css); close(); }}>
                  <span style={{ fontFamily: f.css, fontSize: 14 }}>Aa Bb 123</span>
                  <span className="ml-auto text-[10.5px] text-ink3">{f.label}</span>
                </button>
              ))}
            </div>
          )}
        </Dropdown>

        {/* font size */}
        <Dropdown width={110} button={() => <button className="btn btn-ghost !px-2.5 !py-1.5"><Baseline size={14} /> {s.defaultFontSize} <ChevronDown size={12} /></button>}>
          {(close) => (
            <div className="max-h-[300px] overflow-y-auto">
              {FONT_SIZES.map((sz) => (
                <button key={sz} className="menu-item !py-1.5" onClick={() => { exec("fontSize", String(Math.max(1, Math.min(7, Math.round(Math.log2(sz / 16)) + 4)))); close(); }}>
                  <span style={{ fontSize: Math.min(16, sz) }}>{sz}</span>
                </button>
              ))}
            </div>
          )}
        </Dropdown>

        <Tip label="Bold (Ctrl+B)"><button className="icon-btn" onClick={() => exec("bold")}><Bold size={15} /></button></Tip>
        <Tip label="Italic (Ctrl+I)"><button className="icon-btn" onClick={() => exec("italic")}><Italic size={15} /></button></Tip>
        <Tip label="Underline (Ctrl+U)"><button className="icon-btn" onClick={() => exec("underline")}><Underline size={15} /></button></Tip>
        <Tip label="Strikethrough"><button className="icon-btn" onClick={() => exec("strikeThrough")}><Strikethrough size={15} /></button></Tip>

        {/* colors */}
        <Tip label="Text color"><label className="icon-btn cursor-pointer relative">
          <Palette size={15} />
          <input type="color" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => exec("foreColor", e.target.value)} />
        </label></Tip>
        <Tip label="Highlight"><label className="icon-btn cursor-pointer relative">
          <Highlighter size={15} />
          <input type="color" defaultValue="#FEF08A" className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => exec("hiliteColor", e.target.value)} />
        </label></Tip>
        <Tip label="Clear formatting"><button className="icon-btn" onClick={() => exec("removeFormat")}><Eraser size={15} /></button></Tip>

        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />
        <Tip label={urduMode ? "Switch to English (LTR)" : "اردو (RTL) پر جائیں"}>
          <button className={cx("icon-btn", urduMode && "active")} onClick={() => {
            const next = !urduMode;
            setUrduMode(next);
            setParaDir(next ? "rtl" : "ltr");
            if (next) {
              const def = ALL_FONTS.find((f) => f.id === "jameel")!;
              if (window.getSelection()?.isCollapsed) updateSettings({ defaultDir: "rtl", defaultFont: def.css, defaultFontSize: 18 });
              setParaFont(def.css);
            }
          }}>
            <Languages size={16} />
          </button>
        </Tip>
        <Tip label="Urdu keyboard"><button className={cx("icon-btn", kbOpen && "active")} onClick={() => setKbOpen((o) => !o)}><Keyboard size={16} /></button></Tip>
        <Tip label="۱۲۳ Urdu digits"><button className="icon-btn" onClick={urduDigits} style={{ fontFamily: "'Noto Nastaliq Urdu',serif", fontSize: 13 }}>۱۲۳</button></Tip>
      </div>

      {/* ══ toolbar row 2 ══ */}
      <div className="no-print flex flex-wrap items-center gap-1 border-b bg-surface px-2 py-1.5">
        <Tip label="Align left"><button className="icon-btn" onClick={() => exec("justifyLeft")}><AlignLeft size={15} /></button></Tip>
        <Tip label="Center"><button className="icon-btn" onClick={() => exec("justifyCenter")}><AlignCenter size={15} /></button></Tip>
        <Tip label="Align right"><button className="icon-btn" onClick={() => exec("justifyRight")}><AlignRight size={15} /></button></Tip>
        <Tip label="Justify"><button className="icon-btn" onClick={() => exec("justifyFull")}><AlignJustify size={15} /></button></Tip>
        <Tip label="Line spacing">
          <Dropdown width={150} button={() => <button className="icon-btn"><Ruler size={15} /></button>}>
            {(close) => (
              <>
                {[1, 1.15, 1.5, 1.8, 2, 2.4].map((lh) => (
                  <button key={lh} className="menu-item" onClick={() => { currentBlocks().forEach((b) => (b.style.lineHeight = String(lh))); close(); scheduleSave(); setTimeout(measure, 50); }}>
                    {lh === 1 ? "Single" : lh === 1.15 ? "1.15" : lh === 1.5 ? "1.5" : lh === 1.8 ? "1.8" : lh === 2 ? "Double (Urdu ✓)" : "2.4 (Nastaliq ✓)"}
                  </button>
                ))}
              </>
            )}
          </Dropdown>
        </Tip>
        <Tip label="Bulleted list"><button className="icon-btn" onClick={() => exec("insertUnorderedList")}><List size={15} /></button></Tip>
        <Tip label="Numbered list"><button className="icon-btn" onClick={() => exec("insertOrderedList")}><ListOrdered size={15} /></button></Tip>
        <Tip label="Decrease indent"><button className="icon-btn" onClick={() => exec("outdent")}><IndentDecrease size={15} /></button></Tip>
        <Tip label="Increase indent"><button className="icon-btn" onClick={() => exec("indent")}><IndentIncrease size={15} /></button></Tip>

        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />
        {/* insert */}
        <div className="relative">
          <Dropdown width={230} button={() => <button className="btn btn-ghost !px-2.5 !py-1.5">Insert <ChevronDown size={12} /></button>}>
            {(close) => (
              <>
                <button className="menu-item" onClick={() => { close(); imageInput.current?.click(); }}><ImageIcon size={14} /> Image (upload)</button>
                <button className="menu-item" onClick={() => { close(); const url = prompt("Image URL:"); if (url) { exec("insertHTML", `<img src="${url}" alt="image">`); scheduleSave(); } }}><Link2 size={14} /> Image from URL</button>
                <button className="menu-item" onClick={() => { close(); const url = prompt("Link URL:", "https://"); if (url) exec("createLink", url); }}><Link2 size={14} /> Link</button>
                <button className="menu-item" onClick={() => { close(); exec("insertHorizontalRule"); }}><Minus size={14} /> Horizontal line</button>
                <button className="menu-item" onClick={() => { close(); exec("insertHTML", '<div class="page-break"></div><p><br></p>'); }}><ScissorsSquare size={14} /> Page break</button>
                <button className="menu-item" onClick={() => { close(); exec("insertHTML", '<div class="doc-textbox"><p><br></p></div><p><br></p>'); }}><FileText size={14} /> Text box</button>
                <div className="menu-sep" />
                <div className="px-3 py-1.5 text-[11px] font-bold text-ink3">Table — hover to size</div>
                <div className="px-3 pb-2">
                  <div className="grid grid-cols-6 gap-0.5" onMouseLeave={() => setTableGrid(null)}>
                    {Array.from({ length: 36 }).map((_, i) => {
                      const r = Math.floor(i / 6), c = i % 6;
                      const active = tableGrid && r < tableGrid.r && c < tableGrid.c;
                      return (
                        <button key={i} className={cx("h-5 w-5 rounded-[3px] border transition-colors", active ? "bg-brand border-brand" : "border-line bg-surface2 hover:bg-surface3")}
                          onMouseEnter={() => setTableGrid({ r: r + 1, c: c + 1 })}
                          onClick={() => {
                            if (!tableGrid) return;
                            const rows = Array.from({ length: tableGrid.r }, () => `<tr>${Array.from({ length: tableGrid.c }, () => "<td><br></td>").join("")}</tr>`).join("");
                            exec("insertHTML", `<table>${rows}</table><p><br></p>`);
                            setTableGrid(null); close();
                          }} />
                      );
                    })}
                  </div>
                  <div className="mt-1 text-[10.5px] text-ink3">{tableGrid ? `${tableGrid.r} × ${tableGrid.c} table` : "Hover to preview"}</div>
                </div>
              </>
            )}
          </Dropdown>
        </div>
        <Dropdown width={200} button={() => <button className="btn btn-ghost !px-2.5 !py-1.5"><Table2 size={14} /> Table <ChevronDown size={12} /></button>}>
          {(close) => (
            <>
              {[["rowAbove", "Insert row above"], ["rowBelow", "Insert row below"], ["colLeft", "Insert column left"], ["colRight", "Insert column right"]].map(([op, l]) => (
                <button key={op} className="menu-item" onClick={() => { tableOp(op); close(); }}>{l}</button>
              ))}
              <div className="menu-sep" />
              <button className="menu-item danger" onClick={() => { tableOp("delRow"); close(); }}>Delete row</button>
              <button className="menu-item danger" onClick={() => { tableOp("delCol"); close(); }}>Delete column</button>
              <button className="menu-item danger" onClick={() => { tableOp("delTable"); close(); }}>Delete table</button>
            </>
          )}
        </Dropdown>

        <span className="mx-1 h-5 w-px" style={{ background: "var(--border)" }} />
        <Tip label="Find & replace (Ctrl+F)"><button className={cx("icon-btn", findOpen && "active")} onClick={() => setFindOpen((o) => !o)}><Search size={15} /></button></Tip>
        <Tip label="Page setup (margins, paper)"><button className="icon-btn" onClick={() => setPageSetupOpen(true)}><Settings2 size={15} /></button></Tip>
        <Tip label="Header & footer"><button className="icon-btn" onClick={() => setHfOpen(true)}><PanelTop size={15} /></button></Tip>
        <Tip label="Version history"><button className="icon-btn" onClick={openVersions}><History size={15} /></button></Tip>
        <Tip label="AI assist"><button className="icon-btn" onClick={() => openAi("proofread")}><Sparkles size={15} /></button></Tip>

        <span className="ml-auto flex items-center gap-1.5">
          <button className="btn btn-ghost !px-2.5 !py-1.5" onClick={() => doExport("print")}><Printer size={14} /> Print</button>
          <Dropdown align="right" width={230} button={() => <button className="btn btn-primary !py-1.5"><FileDown size={14} /> Download <ChevronDown size={12} /></button>}>
            {(close) => (
              <>
                {[["docx", "Word document (.docx)"], ["pdf", "PDF — exact look"], ["html", "Web page (.html)"], ["rtf", "Rich text (.rtf)"], ["odt", "OpenDocument (.odt)"], ["txt", "Plain text (.txt)"]].map(([f, l]) => (
                  <button key={f} className="menu-item" onClick={() => { close(); void doExport(f); }}>
                    <FileDown size={14} className="text-ink3" /> {l}
                  </button>
                ))}
              </>
            )}
          </Dropdown>
        </span>
      </div>

      {/* ══ canvas ══ */}
      <div className="doc-canvas relative flex-1 overflow-auto" onClick={(e) => { if (e.target === e.currentTarget) flowRef.current?.focus(); }}>
        <div className="relative" ref={zoomWrap} style={{ width: pw * zoom, margin: "0 auto", minHeight: "100%" }}>
          <div style={{ transform: `scale(${zoom})`, transformOrigin: "top left", width: pw, padding: "26px 0 40px" }}>
            <div className="paper relative mx-auto" ref={paperRef} style={{ width: pw, minHeight: ph, padding: `${s.margins.top * PX_PER_MM}px ${s.margins.right * PX_PER_MM}px ${s.margins.bottom * PX_PER_MM}px ${s.margins.left * PX_PER_MM}px`, fontFamily: s.defaultFont, fontSize: s.defaultFontSize, lineHeight: s.lineSpacing, direction: s.defaultDir }}>
              {s.showHeader && s.headerText ? (
                <div style={{ position: "absolute", top: 8, left: s.margins.left * PX_PER_MM, right: s.margins.right * PX_PER_MM, fontSize: 11, color: "#666", textAlign: s.headerAlign === "justify" ? "center" : s.headerAlign, direction: hasArabicScript(s.headerText) ? "rtl" : "ltr" }}>
                  {s.headerText}
                </div>
              ) : null}
              {s.showFooter && s.footerText ? (
                <div style={{ position: "absolute", bottom: 8, left: s.margins.left * PX_PER_MM, right: s.margins.right * PX_PER_MM, fontSize: 11, color: "#666", textAlign: s.footerAlign === "justify" ? "center" : s.footerAlign, direction: hasArabicScript(s.footerText) ? "rtl" : "ltr" }}>
                  {s.footerText}
                </div>
              ) : null}
              <div
                ref={flowRef}
                className="doc-flow"
                contentEditable
                suppressContentEditableWarning
                spellCheck={false}
                onInput={onInput}
                onKeyDown={onKeyDown}
                onPaste={onPaste}
              />
              {/* page guides */}
              <div className="page-guides">
                {guides.map((y, i) => (
                  <div key={i} className="guide" style={{ top: y }}><span>Page {i + 2}</span></div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {findOpen && <FindReplace flowRef={flowRef} onClose={() => setFindOpen(false)} />}
        {kbOpen && <UrduKeyboard rtl onClose={() => setKbOpen(false)} phonetic={phonetic} onTogglePhonetic={() => setPhonetic((p) => !p)} />}
      </div>

      {/* ══ status bar ══ */}
      <div className="no-print flex items-center gap-4 border-t bg-surface px-4 py-1.5 text-[11.5px] text-ink2">
        <span className="font-medium">Pages {stats.pages}</span>
        <span>{stats.words} words</span>
        <span>{stats.chars} characters</span>
        {saveBadge}
        <span className="ml-auto flex items-center gap-2">
          {urduMode && <span className="chip chip-brand !text-[10px]">اردو RTL</span>}
          <button className="icon-btn !h-6 !w-6" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2)))} aria-label="Zoom out"><Minus size={12} /></button>
          <input type="range" min={50} max={200} value={zoom * 100} onChange={(e) => setZoom(Number(e.target.value) / 100)} className="w-24 accent-[var(--brand)]" />
          <button className="icon-btn !h-6 !w-6" onClick={() => setZoom((z) => Math.min(2, +(z + 0.1).toFixed(2)))} aria-label="Zoom in"><span className="text-[12px]">+</span></button>
          <span className="w-9 text-right">{Math.round(zoom * 100)}%</span>
        </span>
      </div>

      {/* hidden inputs */}
      <input ref={imageInput} type="file" accept="image/*" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const url = await imageFileToDataUrl(f);
        exec("insertHTML", `<img src="${url}" alt="${f.name}">`);
        e.target.value = "";
      }} />

      {/* ══ page setup modal ══ */}
      <Modal open={pageSetupOpen} onClose={() => setPageSetupOpen(false)} title="Page setup" footer={
        <button className="btn btn-primary" onClick={() => setPageSetupOpen(false)}>Done</button>
      }>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(["portrait", "landscape"] as const).map((o) => (
              <button key={o} className={cx("rounded-xl border px-4 py-3 text-[13px] font-medium capitalize", s.orientation === o ? "border-brand bg-brandsoft text-brand" : "border-line")} onClick={() => updateSettings({ orientation: o })}>
                {o}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(["A4", "Letter"] as const).map((p) => (
              <button key={p} className={cx("rounded-xl border px-4 py-3 text-[13px] font-medium", s.paper === p ? "border-brand bg-brandsoft text-brand" : "border-line")} onClick={() => updateSettings({ paper: p })}>
                {p}
              </button>
            ))}
          </div>
          <div>
            <div className="mb-1.5 text-[12px] font-semibold">Margins (mm)</div>
            <div className="grid grid-cols-4 gap-2">
              {(["top", "right", "bottom", "left"] as const).map((m) => (
                <label key={m} className="block">
                  <span className="mb-1 block text-[10.5px] capitalize text-ink3">{m}</span>
                  <input type="number" min={8} max={60} className="input !px-2" value={s.margins[m]} onChange={(e) => updateSettings({ margins: { ...s.margins, [m]: Math.max(8, Math.min(60, Number(e.target.value) || 25)) } })} />
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold">Default font size</span>
              <input type="number" min={10} max={36} className="input" value={s.defaultFontSize} onChange={(e) => updateSettings({ defaultFontSize: Math.max(10, Math.min(36, Number(e.target.value) || 16)) })} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold">Line spacing</span>
              <select className="input" value={s.lineSpacing} onChange={(e) => updateSettings({ lineSpacing: Number(e.target.value) })}>
                {[1, 1.15, 1.3, 1.5, 1.8, 2, 2.2].map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold">Default direction</span>
              <select className="input" value={s.defaultDir} onChange={(e) => updateSettings({ defaultDir: e.target.value as "ltr" | "rtl" })}>
                <option value="ltr">LTR — English</option>
                <option value="rtl">RTL — اردو</option>
              </select>
            </label>
          </div>
        </div>
      </Modal>

      {/* ══ header/footer modal ══ */}
      <Modal open={hfOpen} onClose={() => setHfOpen(false)} title="Header, footer & page numbers" footer={
        <button className="btn btn-primary" onClick={() => setHfOpen(false)}>Done</button>
      }>
        <div className="space-y-3.5">
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={s.showHeader} onChange={(e) => updateSettings({ showHeader: e.target.checked })} /> Show header</label>
          <input className="input" placeholder="Header text — e.g. institution name…" value={s.headerText} onChange={(e) => updateSettings({ headerText: e.target.value })} disabled={!s.showHeader} />
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={s.showFooter} onChange={(e) => updateSettings({ showFooter: e.target.checked })} /> Show footer</label>
          <input className="input" placeholder="Footer text — e.g. address / confidentiality…" value={s.footerText} onChange={(e) => updateSettings({ footerText: e.target.value })} disabled={!s.showFooter} />
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={s.showPageNumbers} onChange={(e) => updateSettings({ showPageNumbers: e.target.checked })} /> Page numbers (PDF/DOCX export)</label>
          <div className="rounded-lg px-3 py-2 text-[11.5px] text-ink3" style={{ background: "var(--surface-2)" }}>
            Headers/footers appear inside the page margins in exports &amp; prints. Urdu text is auto-detected and kept RTL.
          </div>
        </div>
      </Modal>

      {/* ══ versions modal ══ */}
      <Modal open={versionsOpen} onClose={() => setVersionsOpen(false)} title="Version history" footer={
        <button className="btn btn-outline" onClick={async () => {
          const d = currentDoc();
          if (user) { await snapshotVersion({ id: fileId, owner: user.id, kind: "doc", name, content: d } as never, "Manual snapshot"); openVersions(); push("success", "Snapshot saved"); }
        }}><RotateCcw size={13} /> Snapshot now</button>
      }>
        {versions.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-ink3">No versions yet — snapshots are taken every few minutes while editing and before restores.</p>
        ) : (
          <div className="space-y-1">
            {versions.map((v) => (
              <div key={v.id} className="flex items-center justify-between rounded-lg px-3 py-2" style={{ background: "var(--surface-2)" }}>
                <div>
                  <div className="text-[12.5px] font-semibold">{v.label}</div>
                  <div className="text-[11px] text-ink3">{new Date(v.createdAt).toLocaleString()}</div>
                </div>
                <button className="btn btn-soft !py-1 text-[12px]" onClick={async () => {
                  await restoreVersion(fileId, v.id);
                  const rec = await getFile(fileId);
                  if (rec && flowRef.current) {
                    const d = rec.content as DocState;
                    docRef.current = d; setDoc(d); fileRef.current = { name: rec.name, content: d };
                    flowRef.current.innerHTML = d.html;
                    push("success", "Version restored");
                    setVersionsOpen(false);
                  }
                }}>Restore</button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* ══ AI modal ══ */}
      <Modal open={aiOpen} onClose={() => setAiOpen(false)} title="AI assistant" wide>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {[["proofread", "Proofread"], ["rewrite", "Rewrite"], ["summarize", "Summarize"], ["translate", "Translate"], ["letter", "Write letter"]].map(([m, l]) => (
              <button key={m} className={cx("btn !py-1.5 text-[12px]", aiMode === m ? "btn-soft" : "btn-outline")} onClick={() => setAiMode(m)}>{l}</button>
            ))}
          </div>
          {aiMode === "translate" && (
            <select className="input" value={aiTarget} onChange={(e) => setAiTarget(e.target.value)}>
              {["English", "Urdu", "Arabic", "Pashto", "Punjabi"].map((l) => <option key={l}>{l}</option>)}
            </select>
          )}
          <textarea className="input min-h-[110px] font-mono text-[12px]" value={aiText} onChange={(e) => setAiText(e.target.value)} />
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={aiBusy || !aiText.trim()} onClick={runAi}>
              {aiBusy ? <Spinner size={14} /> : <Sparkles size={14} />} Run AI
            </button>
            {aiResult && (
              <button className="btn btn-outline" onClick={() => {
                const sel = window.getSelection();
                if (sel && !sel.isCollapsed) document.execCommand("insertText", false, aiResult);
                else flowRef.current && (flowRef.current.innerHTML = aiResult.split("\n\n").map((p) => `<p>${p}</p>`).join(""));
                scheduleSave(); setAiOpen(false); push("success", "AI text applied");
              }}>Apply to document</button>
            )}
          </div>
          {aiResult && <div className="whitespace-pre-wrap rounded-xl border p-3 text-[13px] leading-relaxed" style={{ borderColor: "var(--border)", background: "var(--surface-2)", direction: hasArabicScript(aiResult) ? "rtl" : "ltr" }}>{aiResult}</div>}
          <p className="text-[11px] text-ink3">AI runs server-side only when the deployment has an API key configured (see .env.example). Everything else in Pinelabs works without it.</p>
        </div>
      </Modal>

      {/* ══ export progress ══ */}
      <Modal open={!!progress} onClose={() => {}} title="Exporting…">
        {progress && <ProgressBar pct={progress.pct} label={progress.label} />}
        <div className="mt-3 flex items-center gap-2 text-[12px] text-ink3"><Loader2 size={13} className="spin" /> Preparing pages with full font fidelity…</div>
      </Modal>
    </div>
  );
}
