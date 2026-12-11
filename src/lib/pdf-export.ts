/* ── PDF export (pixel-perfect WYSIWYG) ────────────────────────────────────
   Strategy: render the exact page content with the browser's text engine
   (perfect Urdu Nastaliq shaping & ligatures), rasterize with html2canvas-pro
   at 2× and slice into A4 pages. Headers/footers incl. page numbers are
   rendered per page — also as browser-rendered text, so Urdu is preserved.
   For selectable-text PDFs, users can use Print → Save as PDF. */
import type { DocState } from "./types";
import { safeFileName, download } from "./utils";

const A4 = { w: 794, h: 1123 };   // px @96dpi portrait
const LETTER = { w: 816, h: 1056 };

export interface PdfProgress { (pct: number, label: string): void }

function mmToPx(mm: number): number { return Math.round(mm * 3.7795); }

/** Build an off-screen clean copy of the paper (no zoom, no UI). */
function buildPrintPaper(doc: DocState): { paper: HTMLDivElement; page: { w: number; h: number } } {
  let page = doc.settings.paper === "Letter" ? { ...LETTER } : { ...A4 };
  if (doc.settings.orientation === "landscape") page = { w: page.h, h: page.w };
  const paper = document.createElement("div");
  paper.className = "paper print-paper";
  paper.style.width = `${page.w}px`;
  paper.style.minHeight = `${page.h}px`;
  paper.style.padding = `${mmToPx(doc.settings.margins.top)}px ${mmToPx(doc.settings.margins.right)}px ${mmToPx(doc.settings.margins.bottom)}px ${mmToPx(doc.settings.margins.left)}px`;
  paper.style.fontFamily = doc.settings.defaultFont;
  paper.style.fontSize = `${doc.settings.defaultFontSize}px`;
  paper.style.lineHeight = String(doc.settings.lineSpacing);
  paper.style.direction = doc.settings.defaultDir === "rtl" ? "rtl" : "ltr";
  paper.innerHTML = doc.html || "<p><br></p>";
  return { paper, page };
}

async function capture(el: HTMLElement, scale = 2, onProgress?: PdfProgress, label = "Rendering"): Promise<HTMLCanvasElement> {
  const { default: html2canvas } = await import("html2canvas-pro");
  if (onProgress) onProgress(30, label);
  return html2canvas(el, {
    scale,
    backgroundColor: "#ffffff",
    useCORS: true,
    logging: false,
  });
}

function sliceCanvas(src: HTMLCanvasElement, y: number, height: number): HTMLCanvasElement {
  const h = Math.max(1, Math.min(height, src.height - y));
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, y, src.width, h, 0, 0, src.width, h);
  return c;
}

/** Render a small text strip (header/footer/page number) to a canvas via the browser engine. */
async function textStrip(text: string, widthPx: number, align: string, rtl: boolean, fontSize = 11, color = "#555555"): Promise<HTMLCanvasElement | null> {
  if (!text) return null;
  const holder = document.createElement("div");
  holder.style.cssText = `position:fixed;left:-9999px;top:0;width:${widthPx}px;font-family:'Inter Variable',sans-serif;font-size:${fontSize}px;color:${color};direction:${rtl ? "rtl" : "ltr"};text-align:${align};white-space:nowrap;overflow:hidden;background:#fff;padding:0`;
  holder.textContent = text;
  document.body.appendChild(holder);
  try {
    return await capture(holder, 2);
  } finally {
    holder.remove();
  }
}

export async function exportDocPdf(doc: DocState, name: string, onProgress?: PdfProgress): Promise<void> {
  onProgress?.(5, "Preparing pages");
  const { paper, page } = buildPrintPaper(doc);
  const holder = document.createElement("div");
  holder.style.cssText = "position:fixed;left:-9999px;top:0;z-index:-1;";
  holder.appendChild(paper);
  document.body.appendChild(holder);
  // ensure webfonts are ready before capture
  try { await (document as Document & { fonts?: FontFaceSet }).fonts?.ready; } catch { /* ignore */ }

  const jsPDF = (await import("jspdf")).default;
  const landscape = doc.settings.orientation === "landscape";
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: landscape ? "landscape" : "portrait", compress: true });
  const pageWpt = landscape ? 841.89 : 595.28;
  const pageHpt = landscape ? 595.28 : 841.89;
  const pxPerPt = page.w / pageWpt;

  // 1. capture the whole flow
  const flow = paper;
  const totalH = Math.max(flow.scrollHeight, page.h);
  paper.style.height = `${totalH}px`;
  const canvas = await capture(flow, 2, onProgress, "Rendering document");
  const pageHpx = page.h;

  // 2. compute page boundaries: natural slicing + forced breaks
  const breakPositions = new Set<number>();
  paper.querySelectorAll<HTMLElement>(".page-break").forEach((pb) => {
    const y = pb.offsetTop;
    // snap to nearest page boundary ≥ y
    const pages = Math.ceil(y / pageHpx);
    breakPositions.add(Math.max(1, pages) * pageHpx);
  });

  const cuts: number[] = [0];
  for (const b of Array.from(breakPositions).sort((x, y) => x - y)) {
    if (b > cuts[cuts.length - 1] + 40 && b < totalH) cuts.push(b);
  }
  if (cuts[cuts.length - 1] < totalH - 20) cuts.push(totalH);

  // 3. header / footer strips
  const s = doc.settings;
  const contentW = page.w - mmToPx(s.margins.left) - mmToPx(s.margins.right);
  const headerCv = s.showHeader && s.headerText
    ? await textStrip(s.headerText, contentW, s.headerAlign === "justify" ? "center" : s.headerAlign, /[\u0600-\u06FF]/.test(s.headerText))
    : null;
  const footerCv = s.showFooter && s.footerText
    ? await textStrip(s.footerText, contentW, s.footerAlign === "justify" ? "center" : s.footerAlign, /[\u0600-\u06FF]/.test(s.footerText))
    : null;
  const pageCount = cuts.length - 1;

  // 4. compose pages
  for (let p = 0; p < pageCount; p++) {
    onProgress?.(40 + Math.round((p / pageCount) * 50), `Building page ${p + 1} of ${pageCount}`);
    const y = cuts[p];
    const h = Math.min(pageHpx, cuts[p + 1] - y);
    if (p > 0) pdf.addPage();
    const slice = sliceCanvas(canvas, y, h);
    const drawHpt = (h / page.w) * pageWpt;
    pdf.addImage(slice.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, pageWpt, drawHpt, undefined, "FAST");

    if (headerCv) {
      const wpt = contentW / pxPerPt;
      const x = mmToPx(s.margins.left) / pxPerPt;
      const stripHpt = headerCv.height / 2 / pxPerPt;
      const topBand = mmToPx(s.margins.top) / pxPerPt;
      const yHead = Math.max(8, topBand / 2 - stripHpt / 2);
      pdf.addImage(headerCv.toDataURL("image/png"), "PNG", x, yHead, wpt, Math.min(18, stripHpt), undefined, "FAST");
    }
    if (footerCv) {
      const wpt = contentW / pxPerPt;
      const x = mmToPx(s.margins.left) / pxPerPt;
      const stripHpt = footerCv.height / 2 / pxPerPt;
      const bottomBand = mmToPx(s.margins.bottom) / pxPerPt;
      const yFoot = pageHpt - Math.max(10, bottomBand / 2 - stripHpt / 2) - stripHpt;
      pdf.addImage(footerCv.toDataURL("image/png"), "PNG", x, yFoot, wpt, Math.min(18, stripHpt), undefined, "FAST");
    }
    if (s.showPageNumbers) {
      const label = `Page ${p + 1} of ${pageCount}`;
      const numCv = await textStrip(label, 160, "center", false, 10, "#666666");
      if (numCv) {
        const wpt = 120;
        const stripHpt = numCv.height / 2 / pxPerPt;
        const yFoot = pageHpt - Math.max(9, mmToPx(s.margins.bottom) / pxPerPt / 2) - stripHpt;
        pdf.addImage(numCv.toDataURL("image/png"), "PNG", (pageWpt - wpt) / 2, Math.max(4, Math.min(pageHpt - 12, yFoot)), wpt, Math.min(14, stripHpt), undefined, "FAST");
      }
    }
  }

  onProgress?.(92, "Finalizing PDF");
  const blob = pdf.output("blob");
  holder.remove();
  download(blob, `${safeFileName(name)}.pdf`);
  onProgress?.(100, "Done");
}

/** Print via the browser engine (native pagination, selectable text, Urdu fonts embedded by the OS). */
export function printDoc(doc: DocState) {
  const prev = document.getElementById("print-root");
  if (prev) prev.remove();
  const { paper, page } = buildPrintPaper(doc);
  paper.style.width = `${page.w}px`;
  paper.style.minHeight = "auto";
  const root = document.createElement("div");
  root.id = "print-root";
  const style = document.createElement("style");
  style.textContent = `@page { size: ${doc.settings.paper === "Letter" ? "letter" : "A4"} ${doc.settings.orientation}; margin: ${doc.settings.margins.top}mm ${doc.settings.margins.right}mm ${doc.settings.margins.bottom}mm ${doc.settings.margins.left}mm; }`;
  root.appendChild(style);
  const inner = document.createElement("div");
  inner.style.cssText = `font-family:${doc.settings.defaultFont};font-size:${doc.settings.defaultFontSize}px;line-height:${doc.settings.lineSpacing};direction:${doc.settings.defaultDir === "rtl" ? "rtl" : "ltr"};color:#111`;
  inner.innerHTML = doc.html || "<p><br></p>";
  root.appendChild(inner);
  // header/footer text before/after content (simple, honest print behavior)
  if (doc.settings.showHeader && doc.settings.headerText) {
    const h = document.createElement("div");
    h.style.cssText = `font-size:11px;color:#555;text-align:${doc.settings.headerAlign === "justify" ? "center" : doc.settings.headerAlign};border-bottom:1px solid #ccc;padding-bottom:4px;margin-bottom:12px;direction:${/[\u0600-\u06FF]/.test(doc.settings.headerText) ? "rtl" : "ltr"}`;
    h.textContent = doc.settings.headerText;
    root.appendChild(h);
  }
  root.appendChild(inner);
  if (doc.settings.showFooter && doc.settings.footerText) {
    const f = document.createElement("div");
    f.style.cssText = `font-size:11px;color:#555;text-align:${doc.settings.footerAlign === "justify" ? "center" : doc.settings.footerAlign};border-top:1px solid #ccc;padding-top:4px;margin-top:12px;direction:${/[\u0600-\u06FF]/.test(doc.settings.footerText) ? "rtl" : "ltr"}`;
    f.textContent = doc.settings.footerText;
    root.appendChild(f);
  }
  document.body.appendChild(root);
  window.print();
  setTimeout(() => root.remove(), 1200);
}
