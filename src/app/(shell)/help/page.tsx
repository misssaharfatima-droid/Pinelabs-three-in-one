"use client";
import React from "react";
import {
  FileText, Table2, Globe, Keyboard, Download, LifeBuoy, ShieldCheck, MessageCircleQuestion,
} from "lucide-react";

const SHORTCUTS: Array<[string, string, string]> = [
  ["Ctrl + K", "Command palette — search files & actions", "Both modules"],
  ["Ctrl + B / I / U", "Bold / italic / underline", "Both modules"],
  ["Ctrl + F", "Find & replace", "Documents"],
  ["Ctrl + S", "Force save (autosave is always on)", "Both modules"],
  ["Ctrl + P", "Print (use “Save as PDF” for perfect text)", "Both modules"],
  ["Ctrl + Z / Y", "Undo / redo", "Both modules"],
  ["Enter / Tab", "Commit cell & move down / right", "Spreadsheets"],
  ["F2", "Edit selected cell", "Spreadsheets"],
  ["Delete", "Clear selected cells", "Spreadsheets"],
  ["Ctrl + C / X / V", "Copy / cut / paste (TSV compatible with Excel)", "Spreadsheets"],
];

function Section({ id, icon, title, children }: { id?: string; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card mb-4 p-5 scroll-mt-16">
      <h3 className="mb-3 flex items-center gap-2 text-[15px] font-bold">{icon} {title}</h3>
      <div className="space-y-2.5 text-[13px] leading-relaxed text-ink2">{children}</div>
    </section>
  );
}

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-[820px] px-6 py-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}><LifeBuoy size={22} /></span>
        <div>
          <h2 className="text-[17px] font-bold">Help &amp; Support</h2>
          <p className="text-[12.5px] text-ink3">Guides for every module, shortcuts and export notes.</p>
        </div>
      </div>

      <Section id="docs" icon={<FileText size={16} className="text-brand" />} title="Word processor">
        <p><strong>Urdu typing:</strong> Toggle <em>اردو</em> in the toolbar to switch new paragraphs to RTL with a Nastaliq font. The phonetic keyboard maps Roman keys to Urdu — type <em>a</em> for ا, <em>sh</em> for ش, <em>kh</em> for خ, <em>T</em> for ٹ, <em>D</em> for ڈ, <em>R</em> for ڑ. The on-screen keyboard shows every mapping; airaab (زبر، زیر، پیش) are on its extras row.</p>
        <p><strong>Bundled fonts:</strong> Jameel Noori Nastaleeq, Noto Nastaliq Urdu, Mehr Nastaliq Web, Noto Naskh Arabic, Noto Sans Arabic — pick them from the font menu; each entry is previewed in its own font.</p>
        <p><strong>Pagination:</strong> The page shows A4/Letter guides and dashed page-break lines. Insert an explicit page break from the Insert menu for full control.</p>
        <p><strong>Headers, footers &amp; margins:</strong> Use Page setup (margins, orientation, paper) and the Header/Footer dialog — they apply to exports and printing too.</p>
      </Section>

      <Section id="exports" icon={<Download size={16} className="text-brand" />} title="Exporting & printing (important)">
        <p><strong>PDF:</strong> “Download PDF” reproduces the page exactly as you see it — browser text shaping keeps Urdu ligatures perfect, and headers/footers/page numbers are drawn on every page. For a <em>text-selectable</em> PDF, use <em>Print → Save as PDF</em> (the browser embeds your fonts natively).</p>
        <p><strong>DOCX:</strong> A real Word file with RTL paragraphs, fonts, sizes, colors, tables, lists, images, headers/footers and page numbers. For the exact Nastaliq look on another machine, install the same Urdu font there (Word substitutes missing fonts otherwise).</p>
        <p><strong>HTML:</strong> Standalone web page referencing Google-hosted Noto fonts. <strong>RTF/TXT:</strong> RTF carries Unicode (Urdu-safe) formatting; TXT is plain text.</p>
        <p><strong>Spreadsheets:</strong> XLSX export keeps values, formulas, colors, borders, merged cells and column widths (Excel-compatible). CSV export is UTF-8 with BOM so Excel opens Urdu correctly. PDF renders each used sheet with grid &amp; styles, fitting the width.</p>
      </Section>

      <Section id="sheets" icon={<Table2 size={16} className="text-info" />} title="Spreadsheets">
        <p><strong>Formulas:</strong> Start with <em>=</em> — SUM, AVERAGE, COUNT, MIN, MAX, IF, VLOOKUP, COUNTIF, SUMIF, CONCAT and 400+ more functions are supported via the HyperFormula engine. Cell editing re-calculates dependents instantly.</p>
        <p><strong>Formatting:</strong> Colors, borders, number formats, merge, wrap, freeze panes, row/column resize, conditional formatting and sort are in the toolbar and right-click menu.</p>
        <p><strong>Charts:</strong> Select a range (first row = series names, first column = labels) and insert a bar, line, pie or area chart.</p>
        <p><strong>Templates:</strong> Attendance, Result sheet, Marksheet + grade calculator, Fee register, Payroll, Budget tracker and Invoice all come with live formulas.</p>
      </Section>

      <Section id="wordpress" icon={<Globe size={16} className="text-warn" />} title="WordPress">
        <p><strong>Connecting:</strong> In your WordPress admin open <em>Users → Profile → Application Passwords</em> (or visit <code>your-site.com/wp-admin/profile.php</code>), add a new Application Password, and paste it in Pinelabs with your username. It is encrypted (AES-GCM) and stored only in this browser; requests are relayed per-request through the Pinelabs proxy and never stored server-side.</p>
        <p><strong>What you can do:</strong> Create/edit/draft/publish/schedule posts &amp; pages, manage categories &amp; tags, upload media, set featured images, and moderate comments — depending on your account role.</p>
        <p><strong>Known REST limits (shown honestly in the app):</strong> Theme/plugin installation, user management and site settings are not available through the WordPress REST API, so those controls are intentionally omitted rather than faked.</p>
      </Section>

      <Section id="shortcuts" icon={<Keyboard size={16} className="text-brand" />} title="Keyboard shortcuts">
        <div className="overflow-hidden rounded-xl border" style={{ borderColor: "var(--border)" }}>
          {SHORTCUTS.map(([k, d, m], i) => (
            <div key={k} className={`grid grid-cols-[150px_1fr_100px] items-center gap-2 px-4 py-2.5 text-[12.5px] ${i % 2 ? "bg-surface2" : ""}`}>
              <span className="kbd !text-[11px]">{k}</span>
              <span>{d}</span>
              <span className="text-[11px] text-ink3">{m}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section id="privacy" icon={<ShieldCheck size={16} className="text-brand" />} title="Privacy & security">
        <p>Pinelabs is local-first: documents, spreadsheets, accounts and WordPress credentials live in your browser&apos;s IndexedDB — not on our servers. The only server interaction is the optional WordPress relay (stateless, no logging) and the optional AI endpoint, which only activates when the deployment owner configures an API key.</p>
      </Section>

      <Section id="faq" icon={<MessageCircleQuestion size={16} className="text-brand" />} title="FAQ">
        <p><strong>Urdu shows boxes/wrong ligatures?</strong> Ensure you picked a bundled Nastaliq font from the font menu (Inter cannot render Arabic script).</p>
        <p><strong>DOCX opens with a different Urdu font?</strong> The target device needs that font installed; embed-perfect layouts use the PDF export.</p>
        <p><strong>WordPress login fails?</strong> Application Passwords require HTTPS (or localhost) sites and a role that can publish. 403 errors mean your role lacks the capability.</p>
        <p><strong>Where are files stored?</strong> In this browser. Use Settings → Export all data for a backup file, and Import backup to restore on another device.</p>
      </Section>

      <Section id="licenses" icon={<ShieldCheck size={16} className="text-brand" />} title="Licenses & attribution">
        <ul className="list-disc space-y-1.5 pl-5">
          <li><strong>Noto Nastaliq Urdu, Noto Naskh Arabic, Noto Sans Arabic, Inter</strong> — SIL Open Font License 1.1 (Google). Bundled via Fontsource.</li>
          <li><strong>Mehr Nastaliq Web</strong> — Mehr Type, included per its license file (npm &quot;mehr&quot;).</li>
          <li><strong>Jameel Noori Nastaleeq</strong> — widely redistributed free Urdu font (based on CRULP Nafees Nastaliq lineage). Included for user convenience; verify its terms for commercial redistribution.</li>
          <li><strong>HyperFormula</strong> — GPLv3 (used under its GPL option; attribution to Handsontable/dream-num style contributors).</li>
          <li><strong>ExcelJS, Dexie, Recharts, lucide-react, jsPDF, html2canvas-pro, docx, JSZip, Next.js, React, Tailwind CSS</strong> — MIT / Apache 2 per respective repos.</li>
          <li><strong>Project references:</strong> MS-Word-Clone, bayaaz, WebUrdu, HarfSaz, qalam-urdu-ocr, inpage (Urdu tooling) and SheetJS / Univer (spreadsheet engines) were studied for functionality and best practices.</li>
        </ul>
      </Section>
    </div>
  );
}
