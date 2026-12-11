/* ── Urdu language engine ──────────────────────────────────────────────────
   Phonetic (InPage-style) keyboard mapping, Urdu digits, RTL helpers.
   The mapping is displayed to users inside the on-screen keyboard panel. */

export const URDU_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

export function toUrduDigits(text: string): string {
  return text.replace(/[0-9]/g, (d) => URDU_DIGITS[Number(d)]);
}

/* Ordered digraph table — longest-first matching at each position. */
const DIGRAPHS: Array<[string, string]> = [
  ["aa", "آ"], ["kh", "خ"], ["gh", "غ"], ["ch", "چ"], ["sh", "ش"],
  ["zh", "ژ"], ["th", "تھ"], ["Th", "ٹھ"], ["ph", "پھ"], ["bh", "بھ"],
  ["dh", "دھ"], ["Dh", "ڈھ"], ["jh", "جھ"], ["rh", "ڑھ"], ["ng", "نگ"],
  ["ee", "ی"], ["oo", "و"], ["ai", "ای"], ["au", "او"],
];

const SINGLE: Record<string, string> = {
  a: "ا", b: "ب", c: "چ", d: "د", e: "ی", f: "ف", g: "گ", h: "ہ",
  i: "ی", j: "ج", k: "ک", l: "ل", m: "م", n: "ن", o: "و", p: "پ",
  q: "ق", r: "ر", s: "س", t: "ت", u: "و", v: "و", w: "و", x: "ص",
  y: "ی", z: "ز",
  A: "آ", B: "ب", C: "چ", D: "ڈ", E: "ی", F: "ف", G: "غ", H: "ح",
  I: "ی", J: "ز", K: "خ", L: "ل", M: "م", N: "ں", O: "و", P: "پ",
  Q: "ق", R: "ڑ", S: "ص", T: "ٹ", U: "ؤ", V: "ؤ", W: "و", X: "ض",
  Y: "ی", Z: "ژ",
  ",": "،", ";": "؛", "?": "؟",
};

/** Transliterate a latin buffer → { out, pending }.
 *  `pending` is the trailing part that may still become a digraph (kept as latin for now). */
export function transliterate(buffer: string): { out: string; pending: string } {
  let out = "";
  let i = 0;
  while (i < buffer.length) {
    const two = buffer.slice(i, i + 2);
    const dg = DIGRAPHS.find(([k]) => k === two);
    if (dg) { out += dg[1]; i += 2; continue; }
    const ch = buffer[i];
    if (SINGLE[ch]) { out += SINGLE[ch]; i += 1; continue; }
    // unknown char (digits etc.) passes through literally
    out += ch; i += 1;
  }
  // If the buffer ends with a letter that could start a digraph, keep it pending
  const last = buffer.slice(-1);
  const couldStartDigraph = /^[kbdtpjrdgnsz]$/i.test(last) && !/[^\w]/.test(last);
  let pending = "";
  if (couldStartDigraph && out.length > 0) {
    // check: did the last consumed char come from a single-letter map?
    const singleOut = SINGLE[last];
    if (singleOut && out.endsWith(singleOut)) {
      out = out.slice(0, -singleOut.length);
      pending = last;
    }
  }
  return { out, pending };
}

/** Full transliteration (nothing pending) — used on word commit. */
export function transliterateFull(buffer: string): string {
  return transliterate(buffer).out + buffer.slice(-0);
}

/* Diacritics (airaab) + special chars for the on-screen keyboard extras row */
export const URDU_AIRAAB: Array<[string, string]> = [
  ["زبر", "\u064E"], ["زیر", "\u0650"], ["پیش", "\u064F"], ["جزم", "\u0652"],
  [" تشدید", "\u0651"], ["دو زبر", "\u064B"], ["دو زیر", "\u064D"],
];

export interface KbKey { ch: string; sub?: string; shift?: string; wide?: number }
/* On-screen Urdu keyboard layout (phonetic order similar to InPage) */
export const URDU_KB_ROWS: KbKey[][] = [
  [{ ch: "۱", sub: "1" }, { ch: "۲", sub: "2" }, { ch: "۳", sub: "3" }, { ch: "۴", sub: "4" }, { ch: "۵", sub: "5" }, { ch: "۶", sub: "6" }, { ch: "۷", sub: "7" }, { ch: "۸", sub: "8" }, { ch: "۹", sub: "9" }, { ch: "۰", sub: "0" }],
  [{ ch: "ق", sub: "q" }, { ch: "و", sub: "w" }, { ch: "ع", sub: "e" }, { ch: "ر", sub: "r" }, { ch: "ت", sub: "t" }, { ch: "ٹ", sub: "T" }, { ch: "ی", sub: "y" }, { ch: "ء", sub: "u" }, { ch: "ئ", sub: "i" }, { ch: "ؤ", sub: "o" }, { ch: "پ", sub: "p" }],
  [{ ch: "ا", sub: "a" }, { ch: "آ", sub: "A" }, { ch: "س", sub: "s" }, { ch: "ش", sub: "sh" }, { ch: "د", sub: "d" }, { ch: "ڈ", sub: "D" }, { ch: "ف", sub: "f" }, { ch: "گ", sub: "g" }, { ch: "ہ", sub: "h" }, { ch: "ج", sub: "j" }, { ch: "ک", sub: "k" }, { ch: "ل", sub: "l" }],
  [{ ch: "ز", sub: "z" }, { ch: "ژ", sub: "Z" }, { ch: "چ", sub: "c" }, { ch: "خ", sub: "kh" }, { ch: "غ", sub: "gh" }, { ch: "ب", sub: "b" }, { ch: "ن", sub: "n" }, { ch: "ں", sub: "N" }, { ch: "م", sub: "m" }, { ch: "ح", sub: "H" }, { ch: "ط", sub: "x" }],
  [{ ch: "ث", sub: "S" }, { ch: "ص", sub: "s" }, { ch: "ض", sub: "X" }, { ch: "ظ", sub: "z" }, { ch: "ڑ", sub: "R" }, { ch: "ۃ", sub: "E" }, { ch: "ھ", sub: "h" }, { ch: "ے", sub: "y" }, { ch: "۔", sub: "." }, { ch: "،", sub: "," }, { ch: "؟", sub: "?" }],
];

/** Common function words for quick proof-reading of Urdu text */
export const URDU_SAMPLE = "اردو دنیا کی وسیع اور خوبصورت زبانوں میں سے ایک ہے۔";

/** Heuristic: does this string contain Arabic-script characters? */
export function hasArabicScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

/** Insert text at the caret inside a contenteditable, keeping history. */
export function insertAtCaret(text: string) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  try {
    document.execCommand("insertText", false, text);
  } catch {
    const range = sel.getRangeAt(0);
    range.deleteContents();
    range.insertNode(document.createTextNode(text));
    range.collapse(false);
    sel.removeAllRanges();
    sel.addRange(range);
  }
}
