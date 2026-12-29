/* ── DOCX export ───────────────────────────────────────────────────────────
   Converts the editor's HTML into a real Microsoft Word document with full
   RTL/Urdu support, images, tables, lists, headers/footers and page setup. */
import {
  AlignmentType, BorderStyle, CharacterSet, Document, Footer, Header, ImageRun, LevelFormat,
  LineRuleType, PageBreak, PageNumber, PageOrientation, Packer, Paragraph,
  ShadingType, Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import { Buffer } from "buffer";
import type { DocState, DocSettings } from "./types";
import { safeFileName } from "./utils";

/* ── Urdu/Arabic font embedding ──────────────────────────────────────────
   Word only shows Jameel/Mehr/Noto correctly if the font exists on the
   reader's machine. We EMBED the actual TTF into the .docx (Word's
   embedded-font feature), so the downloaded file looks identical on any
   computer — including Urdu Nastaliq shaping. */
interface EmbedFont { name: string; data: Buffer; characterSet: "B2" }
const EMBEDDABLE: Record<string, { file: string }> = {
  "Jameel Noori Nastaleeq": { file: "/fonts/JameelNooriNastaleeq.ttf" },
  "Mehr Nastaliq Web": { file: "/fonts/MehrNastaliqWeb.ttf" },
  "Noto Nastaliq Urdu": { file: "/fonts/NotoNastaliqUrdu.ttf" },
  "Noto Naskh Arabic": { file: "/fonts/NotoNaskhArabic.ttf" },
  "Noto Sans Arabic": { file: "/fonts/NotoSansArabic.ttf" },
};

function isArabicScript(t: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(t);
}

function firstFamily(css: string | undefined | null): string | undefined {
  if (!css) return undefined;
  const f = css.split(",")[0].replace(/['"]/g, "").trim();
  return f || undefined;
}

/** Every Urdu/Arabic family the document actually uses, as embeddable fonts. */
async function collectEmbeddedFonts(doc: DocState): Promise<EmbedFont[]> {
  const s = doc.settings;
  const used = new Set<string>();
  const addFromCss = (css?: string | null) => {
    const f = firstFamily(css);
    if (f && EMBEDDABLE[f]) used.add(f);
  };
  addFromCss(s.defaultFont);
  const re = /font-family\s*:\s*'([^']+)'|font-family\s*:\s*([^;"}']+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(doc.html ?? ""))) addFromCss(m[1] ?? m[2]);
  // header/footer in Urdu need the font too
  for (const t of [s.headerText, s.footerText]) {
    if (s.showHeader || s.showFooter) {
      if (t && isArabicScript(t)) {
        const f = firstFamily(s.defaultFont);
        used.add(f && EMBEDDABLE[f] ? f : "Noto Naskh Arabic");
      }
    }
  }
  const out: EmbedFont[] = [];
  for (const name of used) {
    try {
      const res = await fetch(EMBEDDABLE[name].file);
      if (!res.ok) continue;
      out.push({ name, data: Buffer.from(await res.arrayBuffer()), characterSet: CharacterSet.ARABIC });
    } catch { /* font fetch failed — file still exports, font referenced by name */ }
  }
  return out;
}

const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT, start: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT, end: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
};

interface RunFmt {
  bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean;
  color?: string; bg?: string; font?: string; size?: number; rtl?: boolean; break?: number;
}

function hex(color: string): string | undefined {
  if (!color || color === "transparent" || color === "inherit") return undefined;
  const c = color.trim().toLowerCase();
  if (c.startsWith("#")) {
    let h = c.slice(1);
    if (h.length === 3) h = h.split("").map((x) => x + x).join("");
    if (h.length === 6) return h.toUpperCase();
    if (h.length === 8) return h.slice(0, 6).toUpperCase();
    return undefined;
  }
  const m = c.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (m) {
    const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
  }
  return undefined;
}

function pxToHalfPoints(px: number): number { return Math.round(px * 1.5); }
function pxToTwips(px: number): number { return Math.round(px * 15); }
function mmToTwips(mm: number): number { return Math.round(mm * 56.6929); }

function firstFontFamily(style: string | null): string | undefined {
  if (!style) return undefined;
  const m = style.match(/font-family\s*:\s*([^;]+)/i);
  if (!m) return undefined;
  return m[1].split(",")[0].replace(/['"]/g, "").trim() || undefined;
}

async function imageToRun(src: string, el: HTMLImageElement): Promise<ImageRun | null> {
  try {
    let bytes: Uint8Array;
    let mime = "image/png";
    let w = el.naturalWidth || el.width || 400;
    let h = el.naturalHeight || el.height || 300;
    if (src.startsWith("data:")) {
      const m = src.match(/^data:([^;]+);base64,(.*)$/);
      if (!m) return null;
      mime = m[1];
      bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src;
      });
      w = img.width; h = img.height;
    } else {
      const res = await fetch(src);
      const blob = await res.blob();
      mime = blob.type || "image/png";
      if (mime.includes("svg")) {
        // rasterize SVG → PNG via canvas so Word can embed it
        const bitmapUrl = URL.createObjectURL(blob);
        const img = await new Promise<HTMLImageElement>((res2, rej2) => {
          const im = new Image(); im.onload = () => res2(im); im.onerror = rej2; im.src = bitmapUrl;
        });
        const c = document.createElement("canvas");
        c.width = img.width || 400; c.height = img.height || 300;
        c.getContext("2d")!.drawImage(img, 0, 0);
        const dataUrl = c.toDataURL("image/png");
        URL.revokeObjectURL(bitmapUrl);
        mime = "image/png";
        bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (ch) => ch.charCodeAt(0));
        w = c.width; h = c.height;
      } else {
        bytes = new Uint8Array(await blob.arrayBuffer());
        const img = await new Promise<HTMLImageElement>((res2, rej2) => {
          const im = new Image(); im.onload = () => res2(im); im.onerror = rej2;
          im.src = URL.createObjectURL(blob);
        });
        w = img.width; h = img.height;
      }
    }
    // clamp to page content width (portrait A4 default)
    const maxW = 620;
    if (w > maxW) { h = Math.round((h * maxW) / w); w = maxW; }
    const type = mime.includes("jpeg") ? "jpg" : mime.includes("gif") ? "gif" : mime.includes("bmp") ? "bmp" : "png";
    return new ImageRun({ data: bytes, type: type as "png" | "jpg" | "gif" | "bmp", transformation: { width: w, height: h } });
  } catch {
    return null;
  }
}

function styleOf(el: Element): CSSStyleDeclaration | null {
  if (!(el instanceof HTMLElement)) return null;
  return el.style || null;
}

async function collectRuns(node: Node, fmt: RunFmt, out: Array<TextRun | ImageRun | { __pagebreak: true }>): Promise<void> {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? "";
    if (!text) return;
    if (fmt.break) {
      out.push(new TextRun({ break: fmt.break }));
    }
    out.push(new TextRun({
      text,
      bold: fmt.bold || undefined,
      italics: fmt.italic || undefined,
      underline: fmt.underline ? {} : undefined,
      strike: fmt.strike || undefined,
      color: fmt.color,
      shading: fmt.bg ? { type: ShadingType.CLEAR, fill: fmt.bg, color: "auto" } : undefined,
      rightToLeft: fmt.rtl || undefined,
      size: fmt.size ? pxToHalfPoints(fmt.size) : undefined,
      sizeComplexScript: fmt.size ? true : undefined,
      font: fmt.font ? { ascii: fmt.font, hAnsi: fmt.font, cs: fmt.font, eastAsia: fmt.font } : undefined,
    }));
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  const tag = el.tagName;
  if (tag === "BR") { out.push(new TextRun({ break: 1 })); return; }
  if (tag === "IMG") {
    const run = await imageToRun(el.getAttribute("src") ?? "", el as HTMLImageElement);
    if (run) out.push(run);
    return;
  }
  const st = styleOf(el);
  const next: RunFmt = { ...fmt };
  if (tag === "B" || tag === "STRONG") next.bold = true;
  if (tag === "I" || tag === "EM") next.italic = true;
  if (tag === "U") next.underline = true;
  if (tag === "S" || tag === "STRIKE" || tag === "DEL") next.strike = true;
  if (st) {
    const col = hex(st.color); if (col) next.color = col;
    const bg = hex(st.backgroundColor); if (bg && bg !== "FFFFFF") next.bg = bg;
    const ff = firstFontFamily(el.getAttribute("style") ?? ""); if (ff) next.font = ff;
    const fs = st.fontSize; if (fs && fs.endsWith("px")) next.size = parseFloat(fs);
    if (st.direction === "rtl") next.rtl = true;
  }
  if (el.getAttribute("dir") === "rtl") next.rtl = true;
  for (const child of Array.from(el.childNodes)) await collectRuns(child, next, out);
}

interface ParaOpts {
  align?: string; rtl?: boolean; lineHeight?: number; indentPx?: number;
  numbering?: { reference: string; level: number };
  shading?: string;
  keepEmpty?: boolean;
}

function makeParagraph(runs: Array<TextRun | ImageRun>, o: ParaOpts): Paragraph {
  const lineHeight = o.lineHeight ?? (defaultLineHeight > 1 ? defaultLineHeight : undefined);
  return new Paragraph({
    children: runs.length ? runs : [new TextRun("")],
    alignment: o.align && ALIGN[o.align] ? ALIGN[o.align] : undefined,
    bidirectional: o.rtl || undefined,
    spacing: lineHeight ? { line: Math.round(lineHeight * 240), lineRule: LineRuleType.AUTO } : undefined,
    indent: o.indentPx ? { firstLine: pxToTwips(o.indentPx) } : undefined,
    shading: o.shading ? { type: ShadingType.CLEAR, fill: o.shading, color: "auto" } : undefined,
    numbering: o.numbering,
  });
}

/* per-export context (module single-threaded) */
let docSettings: DocSettings | null = null;
let defaultLineHeight = 1.5;

async function blockToDocx(
  block: Element,
  out: Array<Paragraph | Table>,
  listCtx: { reference: string; level: number } | null,
): Promise<void> {
  const tag = block.tagName;
  const st = styleOf(block);
  const opts: ParaOpts = {};
  if (st) {
    const ta = st.textAlign;
    if (ta && ta !== "start") opts.align = ta;
    const lh = parseFloat(st.lineHeight);
    if (lh && st.lineHeight !== "normal") opts.lineHeight = lh;
    const ti = parseFloat(st.textIndent);
    if (ti) opts.indentPx = ti;
    const bg = hex(st.backgroundColor);
    if (bg && bg !== "FFFFFF") opts.shading = bg;
  }
  if (block.getAttribute("dir") === "rtl" || (st && st.direction === "rtl")) opts.rtl = true;
  else if (docSettings?.defaultDir === "rtl" && block.getAttribute("dir") !== "ltr") opts.rtl = true;

  if (tag === "UL" || tag === "OL") {
    const reference = tag === "UL" ? "pl-bullets" : "pl-numbers";
    const level = listCtx ? listCtx.level + 1 : 0;
    for (const li of Array.from(block.children)) {
      if (li.tagName === "LI" || li.tagName === "P" || li.tagName === "DIV") {
        const runs: Array<TextRun | ImageRun> = [];
        await collectRuns(li, {}, runs);
        out.push(makeParagraph(runs, { ...opts, numbering: { reference, level } }));
        // nested lists inside li
        for (const sub of Array.from(li.children)) {
          if (sub.tagName === "UL" || sub.tagName === "OL") await blockToDocx(sub, out, { reference, level });
        }
      }
    }
    return;
  }

  if (tag === "TABLE") {
    out.push(await tableToDocx(block as HTMLTableElement));
    return;
  }

  if (tag === "HR") {
    out.push(new Paragraph({
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "AAAAAA", space: 1 } },
      spacing: { before: 120, after: 120 },
    }));
    return;
  }

  if (block.classList.contains("page-break")) {
    out.push(new Paragraph({ children: [new PageBreak()] }));
    return;
  }

  if (tag === "BLOCKQUOTE") {
    const runs: Array<TextRun | ImageRun> = [];
    await collectRuns(block, { italic: true }, runs);
    out.push(new Paragraph({
      children: runs.length ? runs : [new TextRun("")],
      indent: { left: 720 },
      spacing: { before: 120, after: 120 },
      border: { left: { style: BorderStyle.SINGLE, size: 12, color: "0E7A54", space: 4 } },
      alignment: opts.align && ALIGN[opts.align] ? ALIGN[opts.align] : undefined,
      bidirectional: opts.rtl || undefined,
    }));
    return;
  }

  const runs: Array<TextRun | ImageRun> = [];
  await collectRuns(block, {}, runs);
  out.push(makeParagraph(runs, opts));
}

async function tableToDocx(table: HTMLTableElement): Promise<Table> {
  const rows: TableRow[] = [];
  for (const tr of Array.from(table.rows)) {
    const cells: TableCell[] = [];
    for (const cell of Array.from(tr.cells)) {
      const paras: Paragraph[] = [];
      const st = (cell as HTMLElement).style;
      const bg = hex(st.backgroundColor);
      const inner: Array<Paragraph | Table> = [];
      for (const block of Array.from(cell.children)) {
        if (/^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|PRE|TABLE)$/.test(block.tagName)) await blockToDocx(block, inner, null);
      }
      if (inner.length === 0) {
        const runs: Array<TextRun | ImageRun> = [];
        await collectRuns(cell, {}, runs);
        inner.push(makeParagraph(runs, {}));
      }
      for (const item of inner) {
        if (item instanceof Paragraph) paras.push(item);
      }
      cells.push(new TableCell({
        children: paras.length ? paras : [new Paragraph("")],
        shading: bg ? { type: ShadingType.CLEAR, fill: bg, color: "auto" } : undefined,
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
      }));
    }
    rows.push(new TableRow({ children: cells }));
  }
  return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
}

export async function exportDocx(doc: DocState, title: string): Promise<Blob> {
  const s = doc.settings;
  docSettings = s;
  defaultLineHeight = s.lineSpacing || 1.5;

  const parser = new DOMParser();
  const dom = parser.parseFromString(`<div id="root">${doc.html || "<p></p>"}</div>`, "text/html");
  const root = dom.getElementById("root")!;
  const blocks = Array.from(root.children);

  const children: Array<Paragraph | Table> = [];
  for (const block of blocks) {
    if (/^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|PRE|TABLE|HR)$/.test(block.tagName) || block.classList.contains("page-break")) {
      await blockToDocx(block, children, null);
    } else {
      // loose text/inline content at top level
      const runs: Array<TextRun | ImageRun> = [];
      await collectRuns(block, {}, runs);
      children.push(makeParagraph(runs, {}));
    }
  }
  if (children.length === 0) children.push(new Paragraph(""));

  const landscape = s.orientation === "landscape";
  const isA4 = s.paper !== "Letter";
  const pageW = isA4 ? 11906 : 12240;
  const pageH = isA4 ? 16838 : 15840;
  const size = landscape ? { width: pageH, height: pageW, orientation: PageOrientation.LANDSCAPE } : { width: pageW, height: pageH };

  const defaultFamily = firstFamily(s.defaultFont) ?? "Inter";
  const hfFont = (text: string) => {
    if (!isArabicScript(text)) return undefined;
    const f = firstFamily(s.defaultFont);
    const fam = f && EMBEDDABLE[f] ? f : "Noto Naskh Arabic";
    return { ascii: fam, hAnsi: fam, cs: fam, eastAsia: fam };
  };

  const headerChildren: Paragraph[] = [];
  if (s.showHeader && s.headerText) {
    const fam = hfFont(s.headerText);
    headerChildren.push(new Paragraph({
      children: [new TextRun({ text: s.headerText, size: 18, color: "666666", font: fam, rightToLeft: isArabicScript(s.headerText) || undefined })],
      alignment: (ALIGN[s.headerAlign] ?? AlignmentType.CENTER),
      bidirectional: isArabicScript(s.headerText) || undefined,
      border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC", space: 2 } },
    }));
  }
  const footerChildren: Paragraph[] = [];
  if (s.showFooter && s.footerText) {
    const fam = hfFont(s.footerText);
    footerChildren.push(new Paragraph({
      children: [new TextRun({ text: s.footerText, size: 18, color: "666666", font: fam, rightToLeft: isArabicScript(s.footerText) || undefined })],
      alignment: (ALIGN[s.footerAlign] ?? AlignmentType.CENTER),
      bidirectional: isArabicScript(s.footerText) || undefined,
    }));
  }
  if (s.showPageNumbers) {
    footerChildren.push(new Paragraph({
      children: [new TextRun({ children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], size: 18, color: "666666" })],
      alignment: (ALIGN[s.footerAlign] ?? AlignmentType.CENTER),
    }));
  }

  // embed the Urdu/Arabic fonts the document actually uses
  const embeddedFonts = await collectEmbeddedFonts(doc);

  const d = new Document({
    title,
    creator: "Pinelabs Office Suite",
    description: "Created with Pinelabs — pinelabs-three-in-one.vercel.app",
    fonts: embeddedFonts.length ? embeddedFonts : undefined,
    numbering: {
      config: [
        {
          reference: "pl-bullets",
          levels: [0, 1, 2].map((level) => ({
            level,
            format: LevelFormat.BULLET,
            text: level === 0 ? "\u2022" : level === 1 ? "\u25E6" : "\u25AA",
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
        {
          reference: "pl-numbers",
          levels: [0, 1, 2].map((level) => ({
            level,
            format: LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    styles: {
      default: {
        document: { run: { font: defaultFamily, size: pxToHalfPoints(s.defaultFontSize) } },
      },
    },
    sections: [{
      properties: { page: { size, margin: { top: mmToTwips(s.margins.top), right: mmToTwips(s.margins.right), bottom: mmToTwips(s.margins.bottom), left: mmToTwips(s.margins.left) } } },
      headers: headerChildren.length ? { default: new Header({ children: headerChildren }) } : undefined,
      footers: footerChildren.length ? { default: new Footer({ children: footerChildren }) } : undefined,
      children,
    }],
  });

  return Packer.toBlob(d);
}

export async function downloadDocx(doc: DocState, name: string) {
  const blob = await exportDocx(doc, name);
  const { download } = await import("./utils");
  download(blob, `${safeFileName(name)}.docx`);
}
