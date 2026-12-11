/* Shared type definitions for PINELABS */

export type FileKind = "doc" | "sheet";

export interface Account {
  id: string;
  name: string;
  email: string;
  passHash: string;
  salt: string;
  createdAt: number;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  guest?: boolean;
}

export interface FileRecord {
  id: string;
  owner: string;
  kind: FileKind;
  name: string;
  folderId: string | null;
  starred: 0 | 1;
  content: unknown; // DocState | Workbook
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface FolderRecord {
  id: string;
  owner: string;
  kind: FileKind;
  name: string;
  createdAt: number;
}

export interface VersionRecord {
  id: string;
  fileId: string;
  owner: string;
  snapshot: unknown;
  label: string;
  createdAt: number;
}

export interface WpSite {
  id: string;
  owner: string;
  name: string;
  url: string;
  username: string;
  appPasswordEnc: string;
  createdAt: number;
}

/* ── Word processor ── */
export interface Margins { top: number; right: number; bottom: number; left: number } // mm

export interface DocSettings {
  orientation: "portrait" | "landscape";
  paper: "A4" | "Letter";
  margins: Margins;
  headerText: string;
  footerText: string;
  showHeader: boolean;
  showFooter: boolean;
  showPageNumbers: boolean;
  headerAlign: "left" | "center" | "right" | "justify";
  footerAlign: "left" | "center" | "right" | "justify";
  defaultDir: "ltr" | "rtl";
  defaultFont: string;
  defaultFontSize: number; // px
  lineSpacing: number; // multiplier
}

export interface DocState {
  html: string;
  settings: DocSettings;
}

/* ── Spreadsheet ── */
export interface CellStyle {
  b?: boolean; i?: boolean; u?: boolean; s?: boolean;
  color?: string; bg?: string;
  fontSize?: number; fontFamily?: string;
  align?: "left" | "center" | "right" | "justify";
  valign?: "top" | "middle" | "bottom";
  wrap?: boolean;
  numFmt?: string;
  border?: { t?: string; r?: string; b?: string; l?: string }; // css border shorthand per edge
}

export interface Cell {
  v?: string | number | null; // raw value (number or string); strings starting with '=' are formulas
  s?: number; // style id
}

export interface CondFmtRule {
  id: string;
  range: string; // "A1:C50"
  op: ">" | "<" | ">=" | "<=" | "=" | "!=" | "contains" | "notContains";
  value: string;
  bg?: string;
  color?: string;
  bold?: boolean;
  enabled: boolean;
}

export interface ChartDef {
  id: string;
  type: "bar" | "line" | "pie" | "area";
  title: string;
  range: string;
}

export interface SheetData {
  id: string;
  name: string;
  rows: number;
  cols: number;
  cells: Record<string, Cell>;
  styles: CellStyle[]; // shared style table
  rowH: Record<number, number>;
  colW: Record<number, number>;
  merges: string[]; // "A1:B2"
  frozen: { r: number; c: number };
  condFmt: CondFmtRule[];
  charts: ChartDef[];
  filter: { col: number; allowed: string[] } | null;
}

export interface Workbook {
  sheets: SheetData[];
  active: number;
}
