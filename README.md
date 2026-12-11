# PINELABS — Three-in-One Professional Office Suite

**A premium web-based productivity platform combining a Microsoft Word-style processor with full InPage-style Urdu typography, an Excel-style spreadsheet engine, and a real WordPress management workspace.**

Live: **https://pinelabs-three-in-one.vercel.app**

Built for **Pine Hills INAHS Abbottabad** (pinehills.edu.pk) — the Pine Hills shield is part of the product branding.

---

## ✨ The three modules

### 1 — Word Processor + InPage-style Urdu
- Rich WYSIWYG editing on true A4/Letter pages with margins, orientation, page-break guides and multi-page documents
- Full **RTL support** with paragraph direction, mixed Urdu/English documents and correct punctuation handling
- **Phonetic (InPage-style) keyboard**: type `salam` → Urdu, `kh` → خ, `sh` → ش, `T` → ٹ, `D` → ڈ, `R` → ڑ, with digraph support (th/ph/bh…) and an on-screen Urdu keyboard with airaab (زبر زیر پیش تشدید)
- **Bundled Urdu font library** with live previews in the font menu:
  - Jameel Noori Nastaleeq (bundled TTF)
  - Noto Nastaliq Urdu (bundled)
  - Mehr Nastaliq Web (bundled)
  - Noto Naskh Arabic (bundled)
  - Noto Sans Arabic (bundled)
- Urdu digit conversion (۱۲۳), Urdu-aware line spacing, headers/footers with RTL auto-detection, page numbers
- Tables (insert/resize rows & cols), images (upload/paste/URL), text boxes, links, lists, block quotes, horizontal rules
- Find & replace (Urdu-safe), undo/redo, word/character/page counts, zoom 50–200 %
- Version history (auto snapshots + manual), autosave, template gallery (English + Urdu: درخواست، خط، اعلان، مضمون، بل + Pine Hills letterhead)
- **Exports**: DOCX (real Word file with RTL runs, fonts, tables, images, headers/footers, page numbers), **PDF (pixel-perfect WYSIWYG — browser text shaping keeps every Nastaliq ligature intact)**, HTML, RTF (Unicode, Urdu-safe), TXT, ODT, and native Print (browser embeds fonts, text-selectable PDF via “Save as PDF”)

### 2 — Spreadsheet
- Virtualized grid (smooth with thousands of cells), multiple sheets, sheet rename/duplicate/delete
- **400+ formulas via HyperFormula**: SUM, AVERAGE, COUNT, MIN, MAX, IF, VLOOKUP, COUNTIF, SUMIF, CONCAT… with instant dependent recalculation
- Formatting: fonts, colors, fills, borders (all/outer/none), number formats (#,##0.00, %, PKR…), wrap, alignment, merge/unmerge, freeze rows & columns, row/column resize
- Sorting (A→Z / Z→A), column filters, conditional formatting rules (>, <, =, contains… with color/bold)
- Charts: bar, line, pie, area — live-calculated from ranges via Recharts
- Copy/cut/paste (TSV — Excel compatible), fill handle with formula translation, undo/redo
- Status-bar aggregates (Sum / Avg / Count / Min / Max of selection)
- **Files**: XLSX import & export with styles/merges/widths (ExcelJS), CSV (UTF-8 BOM — Excel opens Urdu correctly), PDF (all sheets, styled), print
- **Templates with live formulas**: Attendance Register, Student Result Sheet, Marksheet + Grade Calculator, Fee Management, Salary & Payroll, Budget Tracker, Sales Invoice

### 3 — WordPress workspace
- Connect **real WordPress sites** via secure **Application Passwords** (never your admin password)
- Multi-site switcher, connection test, per-site disconnect (credential wipe)
- Posts & pages: create, edit, draft, pending, private, **schedule** (status=future + datetime), publish, trash
- Categories & tags (list, create, assign), featured images, excerpt, slug
- Media library: upload (binary), grid with thumbnails, alt/title editing, copy URL, delete
- Comments moderation: approve / unapprove / spam / delete (role-dependent)
- SEO: rich Google-style preview from Yoast (`yoast_head_json`) when the plugin exposes REST data
- Export any post/page as DOCX; content JSON export
- **Honest limitations**: theme/plugin installation, user management and core site settings are *not* possible through the WordPress REST API — Pinelabs deliberately omits fake controls for them

### Platform
- Local-first storage: files, versions, folders and accounts live in the browser's **IndexedDB (Dexie)** — private per account, with autosave, 30-day trash and JSON backup/restore
- Accounts: PBKDF2-SHA256 (120k iterations) hashed passwords via WebCrypto; guest mode available
- WordPress Application Passwords are AES-GCM encrypted with a device key and only ever stored in the user's browser
- Optional AI features (proofread/rewrite/summarize/translate/formula help) activate only when `ZAI_API_KEY` is configured — everything else works without it
- Premium UI: pine-green identity, light/dark mode, command palette (Ctrl+K), toasts, onboarding tour, responsive layout, empty states, keyboard shortcuts

---

## 🚀 Quick start (one-time setup)

```bash
# 1. install
npm install

# 2. run
npm run dev          # http://localhost:3000

# 3. production
npm run build && npm start
```

That's it — **no database server is required**. On first launch, create an account (stored locally) or continue as guest, and the onboarding tour can generate sample files for you.

### Environment variables (`.env.example`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `ZAI_API_KEY` | no | Enables the AI assistant endpoints. Without it, AI buttons show a friendly notice and everything else works. |
| `ZAI_API_BASE` | no | AI provider base URL (default `https://api.z.ai/api/paas/v4`). |
| `AI_MODEL` | no | Model name (default `glm-4.6`). |

### Urdu fonts

All five fonts ship with the app (`public/fonts/` + Fontsource npm packages) — nothing to install. To use your own, drop the `.ttf` into `public/fonts/` and register it in `src/app/globals.css` + `src/lib/fonts.ts`.

### Deploy to Vercel

```bash
npm i -g vercel
vercel link --project pinelabs-three-in-one
vercel env add ZAI_API_KEY        # optional
vercel deploy --prod
```

---

## 🧱 Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript |
| Styling | Tailwind CSS 4 with a custom pine-green design system |
| Word engine | contentEditable page editor + `docx` (DOCX), `jsPDF` + `html2canvas-pro` (PDF), `jszip` (ODT) |
| Formula engine | HyperFormula (GPLv3 option) |
| Spreadsheet files | ExcelJS (XLSX), custom RFC-4180 CSV |
| Charts | Recharts |
| Storage | Dexie (IndexedDB) |
| Icons | lucide-react |
| Fonts | Fontsource (Noto Nastaliq/Naskh/Sans Arabic, Inter) + bundled Jameel Noori Nastaleeq & Mehr Nastaliq |

### Project structure

```
src/
├─ app/
│  ├─ (shell)/            # shell-wrapped pages: dashboard, docs, sheets, wordpress,
│  │                      # templates, trash, settings, help
│  ├─ api/wp/route.ts     # stateless WordPress relay (no storage, no logs)
│  ├─ api/ai/route.ts     # optional AI endpoint (503 when unconfigured)
│  └─ api/health/route.ts
├─ components/
│  ├─ docs/               # DocEditor, UrduKeyboard, FindReplace
│  ├─ sheets/             # SheetWorkbench (grid + engine + I/O)
│  ├─ wp/                 # WpWorkspace
│  └─ shell/              # AppShell, AuthModal, CommandPalette, Onboarding, FileBrowser
└─ lib/
   ├─ docx-export.ts      # HTML → real DOCX (RTL, images, tables, headers)
   ├─ pdf-export.ts       # WYSIWYG PDF + print pipeline
   ├─ misc-exports.ts     # HTML / RTF / TXT / ODT
   ├─ sheet/              # engine (HyperFormula), util, io, pdf, templates
   ├─ doc-templates.ts    # English + Urdu document templates
   ├─ urdu.ts             # phonetic map, Urdu digits, airaab
   ├─ fonts.ts            # font registry with previews
   ├─ wp.ts               # WordPress REST client + AES-GCM vault
   ├─ db.ts / store.ts    # Dexie schema + file/folder/version operations
   └─ auth.tsx / theme.tsx / toast.tsx
```

---

## 🔒 Security notes

- Passwords are salted + PBKDF2-hashed on-device; they never leave the browser.
- WordPress credentials: Application Passwords only, AES-GCM encrypted, stored in IndexedDB on the user's device. The relay (`/api/wp`) forwards each request statelessly — nothing is logged or persisted server-side, and internal/private network targets are rejected.
- No analytics, no tracking, no third-party storage.

## 📄 Licenses & attribution

- **Noto Nastaliq Urdu, Noto Naskh Arabic, Noto Sans Arabic, Inter** — SIL OFL 1.1 (Google/Fontsource)
- **Mehr Nastaliq Web** — Mehr Type (license bundled at `public/fonts/MEHR-LICENSE`)
- **Jameel Noori Nastaleeq** — freely redistributable Urdu font (CRULP Nafees Nastaliq lineage); verify terms for commercial redistribution
- **HyperFormula** — GPLv3 (used under its GPL option)
- **ExcelJS, Dexie, Recharts, lucide-react, jsPDF, html2canvas-pro, docx, jszip, Next.js, React, Tailwind** — MIT/Apache-2.0 per respective repositories
- Open-source references studied during development: `MS-Word-Clone`, `bayaaz`, `WebUrdu`, `HarfSaz`, `qalam-urdu-ocr`, `inpage`, `SheetJS`, `Univer`

---

Made with 🌲 by Pinelabs — Pine Hills INAHS Abbottabad.
