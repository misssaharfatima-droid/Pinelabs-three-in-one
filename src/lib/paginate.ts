/* ── Shared pagination engine ──────────────────────────────────────────────
   ONE source of truth for "where do the pages break", used by:
     • the editor's on-screen page guides,
     • the PDF exporter (per-page capture),
     • the print renderer.
   Model (like Word): every page has the same shape —
        [padT] [content area: contentH] [padB]
   Content flows continuously in the editor; page k+1 starts where the
   flow crosses k*contentH, SNAPPED to a line-safe offset so a line of
   text is never cut in half. Forced .page-break elements snap too.
   All offsets returned are CONTENT-relative (px from flow top). */
import type { DocState, DocSettings } from "./types";

export const PAGE_SIZES = { A4: { w: 794, h: 1123 }, Letter: { w: 816, h: 1056 } } as const;
export const PX_PER_MM = 96 / 25.4; // 3.7795

export interface PaperMetrics {
  pageW: number; pageH: number;          // full page box px
  padT: number; padR: number; padB: number; padL: number; // mm → px
  contentW: number; contentH: number;    // usable area px
  landscape: boolean;
}

export function paperMetrics(s: DocSettings): PaperMetrics {
  const base = PAGE_SIZES[s.paper === "Letter" ? "Letter" : "A4"];
  const landscape = s.orientation === "landscape";
  const pageW = landscape ? base.h : base.w;
  const pageH = landscape ? base.w : base.h;
  const padT = s.margins.top * PX_PER_MM;
  const padR = s.margins.right * PX_PER_MM;
  const padB = s.margins.bottom * PX_PER_MM;
  const padL = s.margins.left * PX_PER_MM;
  return { pageW, pageH, padT, padR, padB, padL, contentW: pageW - padL - padR, contentH: pageH - padT - padB, landscape };
}

/** Fonts we must guarantee are loaded before measuring or capturing. */
export const EMBED_FONT_FAMILIES = [
  "Jameel Noori Nastaleeq",
  "Mehr Nastaliq Web",
  "Noto Nastaliq Urdu",
  "Noto Naskh Arabic",
  "Noto Sans Arabic",
  "Inter Variable",
];

/** Force-load every UI/embedded webfont (document.fonts.ready alone is not
    enough for fonts not yet used in the DOM). Safe to call repeatedly. */
export async function ensureFontsReady(extraFamilies: string[] = []): Promise<void> {
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (!fonts) return;
  const probe = "Aa ب ا ب ا ب اردو ۱۲۳";
  const all = [...new Set([...EMBED_FONT_FAMILIES, ...extraFamilies])];
  await Promise.all(all.map((f) => fonts.load(`16px "${f}"`, probe).catch(() => undefined)));
  await fonts.ready;
}

/** Build an off-screen paper that renders EXACTLY like the editor paper.
    Light theme is forced inline so dark-mode apps still export/print white. */
export function buildPrintPaper(doc: DocState): { paper: HTMLDivElement; flow: HTMLDivElement; metrics: PaperMetrics } {
  const m = paperMetrics(doc.settings);
  const paper = document.createElement("div");
  paper.className = "paper print-paper";
  paper.style.cssText = [
    "position:relative",
    "background:#ffffff",
    "color:#1a1a1a",
    `width:${m.pageW}px`,
    `min-height:${m.pageH}px`,
    `box-sizing:border-box`,
    `padding:${m.padT}px ${m.padR}px ${m.padB}px ${m.padL}px`,
    `font-family:${doc.settings.defaultFont}`,
    `font-size:${doc.settings.defaultFontSize}px`,
    `line-height:${doc.settings.lineSpacing}`,
    `direction:${doc.settings.defaultDir === "rtl" ? "rtl" : "ltr"}`,
    "text-align:start",
  ].join(";");
  const flow = document.createElement("div");
  flow.className = "doc-flow";
  flow.innerHTML = doc.html || "<p><br></p>";
  paper.appendChild(flow);
  return { paper, flow, metrics: m };
}

/* ── line-safe break computation ─────────────────────────────────────────── */

/** Vertical extents of every visual line inside a block, relative to the
    flow's content top, zoom-independent. Uses Range rects (the browser's
    own layout) merged per line. */
function lineBottomsInBlock(block: HTMLElement, flowTopVisual: number, scale: number): number[] {
  const bottoms: number[] = [];
  const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let node: Node | null;
  const seenTops = new Map<number, number>();
  while ((node = walk.nextNode())) {
    const text = node as Text;
    if (!text.data.trim()) continue;
    // split into small chunks so rects map to individual lines
    const len = text.data.length;
    for (let i = 0; i < len; ) {
      const step = Math.min(len, i + 8);
      range.setStart(text, i);
      range.setEnd(text, step);
      for (const r of range.getClientRects()) {
        if (r.height === 0 || r.width === 0) continue;
        const bottom = (r.bottom - flowTopVisual) / scale;
        const top = Math.round((r.top - flowTopVisual) / scale);
        const prev = seenTops.get(top);
        if (prev === undefined || bottom > prev) seenTops.set(top, bottom);
      }
      i = step;
    }
  }
  for (const b of seenTops.values()) bottoms.push(b);
  bottoms.sort((a, b) => a - b);
  return bottoms;
}

/**
 * Compute content-relative page-break offsets, including 0 and totalHeight.
 * `visualScale` = current zoom of the live flow (1 for off-screen clones) —
 * Range rects come back in visual px, we normalize to layout px.
 */
export function computePageBreaks(flow: HTMLElement, m: PaperMetrics, visualScale = 1): number[] {
  const total = Math.max(1, flow.scrollHeight / visualScale);
  const flowRect = flow.getBoundingClientRect();
  const flowTopVisual = flowRect.top;

  // forced breaks (.page-break markers) — content-relative tops
  const forced = new Set<number>();
  flow.querySelectorAll<HTMLElement>(".page-break").forEach((pb) => {
    const r = pb.getBoundingClientRect();
    const top = (r.top - flowTopVisual) / visualScale;
    if (top > 4 && top < total - 4) forced.add(Math.round(top));
  });

  // candidate boundaries: every multiple of contentH
  const bounds: number[] = [];
  for (let y = m.contentH; y < total - 8; y += m.contentH) bounds.push(y);
  forced.forEach((f) => bounds.push(f));
  bounds.sort((a, b) => a - b);

  // top-level blocks for line-snapping
  const blocks = Array.from(flow.children) as HTMLElement[];

  const breaks: number[] = [0];
  for (const b of bounds) {
    const last = breaks[breaks.length - 1];
    if (b <= last + 24) continue; // too close to previous break
    // find the safe cut: largest line-bottom (or block edge) ≤ b
    let safe = -1;
    for (const block of blocks) {
      const br = block.getBoundingClientRect();
      const top = (br.top - flowTopVisual) / visualScale;
      const bottom = (br.bottom - flowTopVisual) / visualScale;
      if (bottom <= b + 0.5) {
        safe = Math.max(safe, bottom); // whole block fits above boundary
        continue;
      }
      if (top >= b) break; // block starts below — later blocks too
      // block straddles b: snap to its last line above the boundary
      const lines = lineBottomsInBlock(block, flowTopVisual, visualScale);
      for (const lb of lines) {
        if (lb <= b + 0.5) safe = Math.max(safe, lb);
        else break;
      }
      if (safe < 0) {
        // no text lines above boundary inside this block (e.g. tall image):
        // if the block itself is taller than a full page we must cut it here
        if (bottom - top > m.contentH - 2) safe = Math.max(safe, b);
      }
    }
    const chosen = safe > last + 24 ? safe : b; // fallback: exact boundary
    if (chosen < total - 24) breaks.push(Math.round(chosen));
  }
  breaks.push(Math.round(total));
  return breaks;
}

/** Slice spec for page k: content between breaks[k] and breaks[k+1]. */
export interface PageSlice { index: number; offset: number; height: number }

export function slicesFromBreaks(breaks: number[], m: PaperMetrics): PageSlice[] {
  const slices: PageSlice[] = [];
  for (let k = 0; k < breaks.length - 1; k++) {
    slices.push({ index: k, offset: breaks[k], height: Math.min(m.contentH, breaks[k + 1] - breaks[k]) });
  }
  return slices.length ? slices : [{ index: 0, offset: 0, height: Math.min(m.contentH, breaks[0] || m.contentH) }];
}

/** Furniture (header / footer / page number) as real DOM so Urdu shaping is
    rendered by the browser engine — identical for PDF capture and print. */
export function buildFurniture(s: DocSettings, m: PaperMetrics, pageNo: number, pageCount: number): HTMLDivElement {
  const wrap = document.createElement("div");
  const rtl = (t: string) => /[\u0600-\u06FF\u0750-\u077F]/.test(t);
  const strip = (text: string, align: string, css: string) => {
    const d = document.createElement("div");
    d.textContent = text;
    d.style.cssText = `position:absolute;${css};font-family:'Inter Variable','Noto Naskh Arabic',sans-serif;font-size:11px;color:#666666;white-space:nowrap;overflow:hidden;text-align:${align === "justify" ? "center" : align};direction:${rtl(text) ? "rtl" : "ltr"};`;
    wrap.appendChild(d);
  };
  if (s.showHeader && s.headerText) {
    strip(s.headerText, s.headerAlign, `top:${Math.max(6, m.padT * 0.5 - 8)}px;left:${m.padL}px;right:${m.padR}px`);
  }
  if (s.showFooter && s.footerText) {
    strip(s.footerText, s.footerAlign, `bottom:${Math.max(6, m.padB * 0.5 - 8)}px;left:${m.padL}px;right:${m.padR}px`);
  }
  if (s.showPageNumbers) {
    const d = document.createElement("div");
    d.textContent = `Page ${pageNo} of ${pageCount}`;
    d.style.cssText = `position:absolute;bottom:${Math.max(4, m.padB * 0.5 - 10)}px;left:0;right:0;text-align:center;font-family:'Inter Variable',sans-serif;font-size:10px;color:#666666;`;
    wrap.appendChild(d);
  }
  return wrap;
}
