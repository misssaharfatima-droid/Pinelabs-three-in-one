/* Font registry for the word processor — Latin + Urdu/Nastaliq/Naskh.
   All fonts are legally distributable; see Settings → About for licenses. */

export interface FontDef {
  id: string;
  label: string;      // display name
  css: string;        // font-family stack
  urdu?: boolean;     // Arabic-script oriented font
  sample?: string;    // preview sample override
}

export const LATIN_FONTS: FontDef[] = [
  { id: "inter", label: "Inter", css: "'Inter Variable', sans-serif" },
  { id: "georgia", label: "Georgia", css: "Georgia, 'Times New Roman', serif" },
  { id: "times", label: "Times New Roman", css: "'Times New Roman', Times, serif" },
  { id: "arial", label: "Arial", css: "Arial, Helvetica, sans-serif" },
  { id: "verdana", label: "Verdana", css: "Verdana, Geneva, sans-serif" },
  { id: "courier", label: "Courier New", css: "'Courier New', Courier, monospace" },
  { id: "trebuchet", label: "Trebuchet MS", css: "'Trebuchet MS', sans-serif" },
  { id: "garamond", label: "Garamond", css: "Garamond, 'EB Garamond', serif" },
];

export const URDU_FONTS: FontDef[] = [
  { id: "jameel", label: "Jameel Noori Nastaleeq", css: "'Jameel Noori Nastaleeq', 'Noto Nastaliq Urdu', serif", urdu: true, sample: "اردو نستعلیق" },
  { id: "notonastaliq", label: "Noto Nastaliq Urdu", css: "'Noto Nastaliq Urdu', serif", urdu: true, sample: "اردو نستعلیق" },
  { id: "mehr", label: "Mehr Nastaliq Web", css: "'Mehr Nastaliq Web', 'Noto Nastaliq Urdu', serif", urdu: true, sample: "اردو نستعلیق" },
  { id: "notonaskh", label: "Noto Naskh Arabic", css: "'Noto Naskh Arabic', serif", urdu: true, sample: "خط نسخ عربی" },
  { id: "notosansar", label: "Noto Sans Arabic", css: "'Noto Sans Arabic', sans-serif", urdu: true, sample: "خط نسخ عربی" },
];

export const ALL_FONTS: FontDef[] = [...URDU_FONTS, ...LATIN_FONTS];

export function fontById(id: string): FontDef | undefined {
  return ALL_FONTS.find((f) => f.id === id || f.label === id);
}

export function cssToLabel(css: string): string {
  const first = css.split(",")[0].replace(/['"]/g, "").trim();
  const f = ALL_FONTS.find((x) => x.css.split(",")[0].replace(/['"]/g, "").trim() === first);
  return f?.label ?? first;
}

export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 56, 72];

/* Urdu line-height bump: Nastaliq needs generous vertical room */
export function lineHeightFor(css: string, base: number): number {
  const isNastaliq = /Nastaliq|Jameel|Mehr/i.test(css);
  return isNastaliq ? Math.max(base, 2.0) : base;
}
