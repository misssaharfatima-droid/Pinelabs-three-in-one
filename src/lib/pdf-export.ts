/* ── PDF export & print (true WYSIWYG) ─────────────────────────────────────
   Both paths share the pagination engine in ./paginate, so:
     editor page guides  ==  PDF pages  ==  printed pages.
   PDF: each page is captured individually through a page-sized window at
   3× scale (≈288 DPI) — no giant canvas, so documents of ANY length export
   completely, and Urdu Nastaliq shaping stays crisp (browser text engine
   renders it; we just rasterize at high DPI).
   Print: the same page boxes are placed in the print flow with
   @page { margin: 0 }, so the printer output matches the screen 1:1 and
   the OS print engine embeds real vector text + fonts. */
import type { DocState } from "./types";
import { safeFileName, download } from "./utils";
import {
  buildPrintPaper, buildFurniture, computePageBreaks, slicesFromBreaks,
  ensureFontsReady, paperMetrics, type PageSlice, type PaperMetrics,
} from "./paginate";

const CAPTURE_SCALE = 3; // 96dpi × 3 ≈ 288dpi

export interface PdfProgress { (pct: number, label: string): void }

/** Families actually referenced inside the document (inline styles + default). */
function usedFontFamilies(doc: DocState): string[] {
  const fams = new Set<string>();
  const push = (s?: string | null) => {
    if (!s) return;
    const m = s.match(/font-family\s*:\s*([^;"]+)/i);
    if (m) m[1].split(",").forEach((f) => {
      const name = f.replace(/['"]/g, "").trim();
      if (name && !/^(sans-serif|serif|monospace|cursive|fantasy|system-ui|ui-sans-serif)$/i.test(name)) fams.add(name);
    });
  };
  push(doc.settings.defaultFont);
  const re = /font-family\s*:\s*'([^']+)'|font-family\s*:\s*([^;"}']+)/gi;
  let mm: RegExpExecArray | null;
  while ((mm = re.exec(doc.html ?? ""))) push(mm[0]);
  return Array.from(fams);
}

/** A page window: the page box (which holds furniture) with a CONTENT CLIP
    that shows exactly flow range [s.offset, s.offset + contentH) — nothing
    from neighbouring pages can bleed in. */
function makePageWindow(paper: HTMLDivElement, m: PaperMetrics, slice: PageSlice): HTMLDivElement {
  const win = document.createElement("div");
  win.style.cssText = `position:relative;width:${m.pageW}px;height:${m.pageH}px;overflow:hidden;background:#ffffff;`;
  const clip = document.createElement("div");
  clip.style.cssText = `position:absolute;top:${m.padT}px;left:${m.padL}px;width:${m.contentW}px;height:${Math.min(slice.height, m.contentH)}px;overflow:hidden;`;
  paper.style.position = "absolute";
  paper.style.top = `${-(m.padT + slice.offset)}px`;
  paper.style.left = `${-m.padL}px`; // cancel the clip's left offset vs paper padding
  paper.style.boxShadow = "none";
  clip.appendChild(paper);
  win.appendChild(clip);
  return win;
}

export async function exportDocPdf(doc: DocState, name: string, onProgress?: PdfProgress): Promise<void> {
  onProgress?.(4, "Preparing fonts");
  await ensureFontsReady(usedFontFamilies(doc));

  const { paper, flow, metrics: m } = buildPrintPaper(doc);
  const stage = document.createElement("div");
  stage.style.cssText = "position:fixed;left:-10000px;top:0;z-index:-1;background:#ffffff;";
  // keep forced page-break markers out of the output but layout-identical
  const markerStyle = document.createElement("style");
  markerStyle.textContent = ".pinelabs-export .doc-flow .page-break{border-top-color:transparent !important}.pinelabs-export .doc-flow .page-break::after{display:none !important}";
  stage.className = "pinelabs-export";
  stage.appendChild(markerStyle);

  // measurement needs the paper laid out at final width
  const holder = document.createElement("div");
  holder.style.cssText = "position:fixed;left:-10000px;top:0;width:" + m.pageW + "px;";
  holder.appendChild(paper);
  document.body.appendChild(stage).appendChild(holder);

  // let layout settle (fonts already loaded above)
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  onProgress?.(12, "Measuring pages");
  const breaks = computePageBreaks(flow, m, 1);
  const slices = slicesFromBreaks(breaks, m);
  const pageCount = slices.length;

  const { default: html2canvas } = await import("html2canvas-pro");
  const jsPDF = (await import("jspdf")).default;
  const pdf = new jsPDF({
    unit: "pt",
    format: doc.settings.paper === "Letter" ? "letter" : "a4",
    orientation: m.landscape ? "landscape" : "portrait",
    compress: true,
  });
  const pageWpt = pdf.internal.pageSize.getWidth();
  const pageHpt = pdf.internal.pageSize.getHeight();

  for (let k = 0; k < pageCount; k++) {
    onProgress?.(15 + Math.round((k / pageCount) * 78), `Rendering page ${k + 1} of ${pageCount}`);
    const win = makePageWindow(paper, m, slices[k]);
    win.appendChild(buildFurniture(doc.settings, m, k + 1, pageCount));
    // stage → window replaces holder content; paper keeps flowing (same node)
    stage.appendChild(win);
    const canvas = await html2canvas(win, {
      scale: CAPTURE_SCALE,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
    });
    if (k > 0) pdf.addPage(doc.settings.paper === "Letter" ? "letter" : "a4", m.landscape ? "landscape" : "portrait");
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, pageWpt, pageHpt, undefined, "FAST");
    canvas.width = 0; canvas.height = 0; // free memory eagerly
    win.remove();
    await new Promise((r) => setTimeout(r, 0)); // yield to UI
  }

  onProgress?.(95, "Finalizing PDF");
  const blob = pdf.output("blob");
  stage.remove();
  download(blob, `${safeFileName(name)}.pdf`);
  onProgress?.(100, "Done");
}

/** Print via the browser engine — SAME page boxes as the PDF export, so
    what you see on screen is exactly what prints. Real vector text with
    the loaded webfonts (including Urdu Nastaliq). */
export function printDoc(doc: DocState): void {
  const prev = document.getElementById("print-root");
  if (prev) prev.remove();

  const m = paperMetrics(doc.settings);
  const root = document.createElement("div");
  root.id = "print-root";

  const sizeName = doc.settings.paper === "Letter" ? "letter" : "A4";
  const style = document.createElement("style");
  style.textContent = `
    @page { size: ${sizeName} ${m.landscape ? "landscape" : "portrait"}; margin: 0; }
    #print-root { position: static !important; inset: auto !important; margin: 0 !important; padding: 0 !important; }
    #print-root .print-page { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    #print-root .doc-flow .page-break { border-top-color: transparent !important; }
    #print-root .doc-flow .page-break::after { display: none !important; }
    #print-root .doc-flow [contenteditable] { outline: none; }
  `;
  root.appendChild(style);

  document.body.appendChild(root);
  // We build pages asynchronously (fonts must be ready), then call print.
  (async () => {
    await ensureFontsReady(usedFontFamilies(doc));
    const { paper, flow, metrics } = buildPrintPaper(doc);
    const holder = document.createElement("div");
    holder.style.cssText = `position:fixed;left:-10000px;top:0;width:${metrics.pageW}px;`;
    holder.appendChild(paper);
    document.body.appendChild(holder);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const breaks = computePageBreaks(flow, metrics, 1);
    const slices = slicesFromBreaks(breaks, metrics);
    holder.remove();

    const total = slices.length;
    slices.forEach((s, k) => {
      const pageBox = document.createElement("div");
      pageBox.className = "print-page";
      // 1px slack prevents a phantom blank page from sub-pixel rounding
      pageBox.style.cssText = [
        `width:${metrics.pageW}px`,
        `height:${metrics.pageH - 1}px`,
        "overflow:hidden",
        "position:relative",
        "background:#ffffff",
        "color:#1a1a1a",
        `font-family:${doc.settings.defaultFont}`,
        `font-size:${doc.settings.defaultFontSize}px`,
        `line-height:${doc.settings.lineSpacing}`,
        `direction:${doc.settings.defaultDir === "rtl" ? "rtl" : "ltr"}`,
        k < total - 1 ? "break-after:page;page-break-after:always;" : "",
      ].join(";");
      const { paper: pagePaper } = buildPrintPaper(doc);
      const clip = document.createElement("div");
      clip.style.cssText = `position:absolute;top:${metrics.padT}px;left:${metrics.padL}px;width:${metrics.contentW}px;height:${Math.min(s.height, metrics.contentH)}px;overflow:hidden;`;
      pagePaper.style.position = "absolute";
      pagePaper.style.top = `${-(metrics.padT + s.offset)}px`;
      pagePaper.style.left = `${-metrics.padL}px`; // cancel the clip's left offset vs paper padding
      pagePaper.style.boxShadow = "none";
      pagePaper.style.minHeight = "0";
      clip.appendChild(pagePaper);
      pageBox.appendChild(clip);
      pageBox.appendChild(buildFurniture(doc.settings, metrics, k + 1, total));
      root.appendChild(pageBox);
    });

    window.print();
    setTimeout(() => root.remove(), 2000);
  })();
}
