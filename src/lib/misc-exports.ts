/* ── HTML / TXT / RTF / ODT exports ─────────────────────────────────────── */
import type { DocState } from "./types";
import { safeFileName, download } from "./utils";

export function exportTxt(doc: DocState, name: string) {
  const holder = document.createElement("div");
  holder.innerHTML = doc.html || "";
  const text = (holder.textContent ?? "").replace(/\u00A0/g, " ");
  download(new Blob([text], { type: "text/plain;charset=utf-8" }), `${safeFileName(name)}.txt`);
}

export async function exportHtml(doc: DocState, name: string) {
  const s = doc.settings;
  const html = `<!DOCTYPE html>
<html lang="${s.defaultDir === "rtl" ? "ur" : "en"}" dir="${s.defaultDir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(name)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400..700&family=Noto+Naskh+Arabic:wght@400..700&family=Noto+Sans+Arabic:wght@400..700&family=Inter:wght@400..800&display=swap" rel="stylesheet">
<style>
  @page { size: ${s.paper === "Letter" ? "letter" : "A4"} ${s.orientation}; margin: ${s.margins.top}mm ${s.margins.right}mm ${s.margins.bottom}mm ${s.margins.left}mm; }
  body { font-family: ${s.defaultFont}; font-size: ${s.defaultFontSize}px; line-height: ${s.lineSpacing}; color: #1a1a1a; max-width: 794px; margin: 0 auto; padding: 24px; background: #fff; }
  p { margin: 0 0 6px; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #b9c3bc; padding: 6px 9px; }
  th { background: #eef3ef; }
  blockquote { border-left: 3px solid #0e7a54; padding: 4px 14px; color: #44514a; background: #f6f9f7; }
  .page-break { page-break-after: always; border-top: 1.5px dashed #9fb3a7; }
  img { max-width: 100%; }
  header.doc-header { text-align: ${s.headerAlign === "justify" ? "center" : s.headerAlign}; font-size: 12px; color: #555; border-bottom: 1px solid #ddd; padding-bottom: 6px; }
  footer.doc-footer { text-align: ${s.footerAlign === "justify" ? "center" : s.footerAlign}; font-size: 12px; color: #555; border-top: 1px solid #ddd; padding-top: 6px; }
</style>
</head>
<body>
${s.showHeader && s.headerText ? `<header class="doc-header">${escapeHtml(s.headerText)}</header>` : ""}
${s.showHeader && s.headerText ? "" : ""}
${doc.html || "<p></p>"}
${s.showFooter && s.footerText ? `<footer class="doc-footer">${escapeHtml(s.footerText)}</footer>` : ""}
</body>
</html>`;
  download(new Blob([html], { type: "text/html;charset=utf-8" }), `${safeFileName(name)}.html`);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/* ── RTF ─────────────────────────────────────────────────────────────────── */
function rtfUnicode(ch: string): string {
  const cp = ch.codePointAt(0)!;
  if (cp < 128) return ch === "\\" || ch === "{" || ch === "}" ? `\\${ch}` : ch;
  const signed = cp > 32767 ? cp - 65536 : cp;
  return `\\u${signed}?`;
}

export function exportRtf(doc: DocState, name: string) {
  const holder = document.createElement("div");
  holder.innerHTML = doc.html || "";
  const out: string[] = [];
  out.push(`{\\rtf1\\ansi\\ansicpg65001\\deff0\\uc1`);
  out.push(`{\\fonttbl{\\f0\\fswiss Inter;}{\\f1\\fnil Jameel Noori Nastaleeq;}{\\f2\\fnil Noto Nastaliq Urdu;}}`);
  out.push(`{\\colortbl;\\red0\\green0\\blue0;\\red77\\green77\\blue77;}`);
  out.push(`\\viewkind4\\uc1\\pard\\fs24`);
  let listN = 0;
  const walk = (node: Element, ctx: { rtl: boolean }) => {
    for (const child of Array.from(node.children)) {
      const tag = child.tagName;
      const st = (child as HTMLElement).style;
      const rtl = ctx.rtl || child.getAttribute("dir") === "rtl" || st.direction === "rtl";
      if (tag === "UL" || tag === "OL") {
        listN = 0;
        for (const li of Array.from(child.children)) {
          listN++;
          out.push(`\\pard\\fi-360\\li720${rtl ? "\\rtlpar" : ""} ${tag === "UL" ? "\\bullet" : `${listN}.`} `);
          out.push(inlineRtf(li, { rtl }));
          out.push("\\par");
        }
        out.push("\\pard");
        continue;
      }
      if (tag === "TABLE") {
        for (const tr of Array.from((child as HTMLTableElement).rows)) {
          const cellTxt = Array.from(tr.cells).map((td) => plainRtf(td)).join("\\tab ");
          out.push(`${rtl ? "\\rtlpar" : ""}${cellTxt}\\par`);
        }
        continue;
      }
      if (child.classList.contains("page-break")) { out.push("\\page"); continue; }
      const isHead = /^H[1-6]$/.test(tag);
      const align = st.textAlign === "center" ? "\\qc" : st.textAlign === "right" ? "\\qr" : st.textAlign === "justify" ? "\\qj" : "\\ql";
      out.push(`\\pard${align}${rtl ? "\\rtlpar" : ""}${isHead ? "\\b\\fs44" : ""} `);
      out.push(inlineRtf(child, { rtl }));
      out.push(isHead ? "\\b0\\fs24\\par" : "\\par");
    }
  };
  const inlineRtf = (el: Element, ctx: { rtl?: boolean; b?: boolean; i?: boolean; u?: boolean }): string => {
    let s = "";
    const emit = (n: Node, fmt: { b?: boolean; i?: boolean; u?: boolean }) => {
      if (n.nodeType === Node.TEXT_NODE) {
        let t = "";
        if (fmt.b) t += "\\b ";
        if (fmt.i) t += "\\i ";
        if (fmt.u) t += "\\ul ";
        t += (n.textContent ?? "").split("").map(rtfUnicode).join("");
        if (fmt.u) t += "\\ulnone ";
        if (fmt.i) t += "\\i0 ";
        if (fmt.b) t += "\\b0 ";
        s += t;
        return;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      const e = n as Element;
      if (e.tagName === "BR") { s += "\\line "; return; }
      const nf = { ...fmt };
      if (e.tagName === "B" || e.tagName === "STRONG") nf.b = true;
      if (e.tagName === "I" || e.tagName === "EM") nf.i = true;
      if (e.tagName === "U") nf.u = true;
      for (const c of Array.from(e.childNodes)) emit(c, nf);
    };
    for (const c of Array.from(el.childNodes)) emit(c, ctx);
    return s;
  };
  const plainRtf = (el: Element): string => (el.textContent ?? "").split("").map(rtfUnicode).join("");
  walk(holder, { rtl: doc.settings.defaultDir === "rtl" });
  out.push("}");
  download(new Blob([out.join("\n")], { type: "application/rtf;charset=utf-8" }), `${safeFileName(name)}.rtf`);
}

/* ── ODT (OpenDocument Text — text, headings, RTL, lists, basic styling) ── */
function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export async function exportOdt(doc: DocState, name: string) {
  const JSZip = (await import("jszip")).default;
  const holder = document.createElement("div");
  holder.innerHTML = doc.html || "";
  const body: string[] = [];

  const inline = (el: Element, rtl: boolean): string => {
    let s = "";
    const emit = (n: Node, fmt: { b?: boolean; i?: boolean; u?: boolean; rtl?: boolean }) => {
      if (n.nodeType === Node.TEXT_NODE) {
        const style = `T${fmt.b ? "B" : ""}${fmt.i ? "I" : ""}${fmt.u ? "U" : ""}`;
        const cls = style === "T" ? "" : ` text:style-name="${style}"`;
        s += `<text:span${cls}>${xmlEscape(n.textContent ?? "")}</text:span>`;
        return;
      }
      if (n.nodeType !== Node.ELEMENT_NODE) return;
      const e = n as Element;
      if (e.tagName === "BR") { s += "<text:line-break/>"; return; }
      const nf = { ...fmt };
      if (e.tagName === "B" || e.tagName === "STRONG") nf.b = true;
      if (e.tagName === "I" || e.tagName === "EM") nf.i = true;
      if (e.tagName === "U") nf.u = true;
      for (const c of Array.from(e.childNodes)) emit(c, nf);
    };
    for (const c of Array.from(el.childNodes)) emit(c, { rtl });
    return s;
  };

  const walk = (node: Element, rtlBase: boolean) => {
    for (const child of Array.from(node.children)) {
      const st = (child as HTMLElement).style;
      const rtl = rtlBase || child.getAttribute("dir") === "rtl" || st.direction === "rtl";
      const dirAttr = rtl ? ' fo:text-align="end" style:name="RTL"' : "";
      void dirAttr;
      const align = st.textAlign === "center" ? ' fo:text-align="center"' : st.textAlign === "right" ? ' fo:text-align="end"' : st.textAlign === "justify" ? ' fo:text-align="justify"' : rtl ? ' fo:text-align="end"' : "";
      const styleName = `P_${align ? align.replace(/[^a-z]/g, "") : "def"}${rtl ? "R" : "L"}`;
      const styleDecl = `<style:style style:name="${styleName}" style:family="paragraph"><style:paragraph-properties${align}${rtl ? ' style:writing-mode="rl-tb"' : ""}/></style:style>`;
      stylesSet.add(styleDecl);
      const tag = child.tagName;
      if (tag === "UL" || tag === "OL") {
        const listId = `L${listCounter++}`;
        lists.add(`<text:list-style style:name="${listId}">${tag === "OL" ? '<text:list-level-style-number text:level="1" style:num-format="1"><style:list-level-properties text:space-before="0.5cm" text:min-label-width="0.5cm"/></text:list-level-style-number>' : '<text:list-level-style-bullet text:level="1" text:bullet-char="•"><style:list-level-properties text:space-before="0.5cm" text:min-label-width="0.5cm"/></text:list-level-style-bullet>'}</text:list-style>`);
        body.push(`<text:list text:style-name="${listId}">`);
        for (const li of Array.from(child.children)) {
          body.push(`<text:list-item><text:p text:style-name="${styleName}">${inline(li, rtl)}</text:p></text:list-item>`);
        }
        body.push("</text:list>");
        continue;
      }
      if (tag === "TABLE") {
        const tblEl = child as HTMLTableElement;
        const rowsN = tblEl.rows.length;
        const colsN = tblEl.rows[0]?.cells.length ?? 1;
        const tid = `T${tblCounter++}`;
        body.push(`<table:table table:name="${tid}" table:style-name="Tbl"><table:table-column table:number-columns-repeated="${colsN}"/>`);
        for (const tr of Array.from(tblEl.rows)) {
          body.push("<table:table-row>");
          for (const td of Array.from(tr.cells)) {
            body.push(`<table:table-cell office:value-type="string"><text:p text:style-name="${styleName}">${xmlEscape((td as HTMLElement).innerText || "")}</text:p></table:table-cell>`);
          }
          body.push("</table:table-row>");
        }
        body.push("</table:table>");
        void rowsN;
        continue;
      }
      if (child.classList.contains("page-break")) continue;
      const isHead = /^H[1-6]$/.test(tag);
      const lvl = isHead ? Number(tag[1]) : 1;
      if (isHead) {
        body.push(`<text:h text:outline-level="${lvl}" text:style-name="${styleName}">${inline(child, rtl)}</text:h>`);
      } else {
        body.push(`<text:p text:style-name="${styleName}">${inline(child, rtl)}</text:p>`);
      }
    }
  };

  const stylesSet = new Set<string>();
  const lists = new Set<string>();
  let listCounter = 1;
  let tblCounter = 1;
  walk(holder, doc.settings.defaultDir === "rtl");

  const zip = new JSZip();
  zip.file("mimetype", "application/vnd.oasis.opendocument.text", { compression: "STORE" });
  zip.file("META-INF/manifest.xml", `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2">
 <manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="application/vnd.oasis.opendocument.text"/>
 <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`);
  zip.file("styles.xml", `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.2">
 <office:styles>
  <style:default-style style:family="paragraph"><style:text-properties fo:font-size="${doc.settings.defaultFontSize}pt"/></style:default-style>
 </office:styles>
</office:document-styles>`);
  zip.file("content.xml", `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" office:version="1.2">
 <office:automatic-styles>
  ${[...stylesSet].join("\n  ")}
  <style:style style:name="Tbl" style:family="table"><style:table-properties style:width="100%"/></style:style>
  ${[...lists].join("\n  ")}
 </office:automatic-styles>
 <office:body><office:text>
  ${body.join("\n  ")}
 </office:text></office:body>
</office:document-content>`);
  const blob = await zip.generateAsync({ type: "blob", mimeType: "application/vnd.oasis.opendocument.text" });
  download(blob, `${safeFileName(name)}.odt`);
}
