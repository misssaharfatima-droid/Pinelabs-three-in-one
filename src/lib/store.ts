/* File & folder operations over Dexie — the personal workspace layer. */
import db, { uid } from "./db";
import type { FileKind, FileRecord, DocState, Workbook, SheetData, FolderRecord } from "./types";

export async function createFile(owner: string, kind: FileKind, name: string, content: unknown, folderId: string | null = null): Promise<FileRecord> {
  const now = Date.now();
  const rec: FileRecord = { id: uid(), owner, kind, name: name.trim() || defaultName(kind), folderId, starred: 0, content, createdAt: now, updatedAt: now, deletedAt: null };
  await db.files.add(rec);
  return rec;
}

export function defaultName(kind: FileKind): string {
  return kind === "doc" ? "Untitled document" : "Untitled spreadsheet";
}

export async function saveFile(id: string, content: unknown) {
  await db.files.update(id, { content, updatedAt: Date.now() });
}

export async function renameFile(id: string, name: string) {
  await db.files.update(id, { name: name.trim() || "Untitled", updatedAt: Date.now() });
}

export async function getFile(id: string): Promise<FileRecord | undefined> {
  return db.files.get(id);
}

export async function duplicateFile(id: string): Promise<FileRecord | undefined> {
  const f = await db.files.get(id);
  if (!f) return undefined;
  const now = Date.now();
  const copy: FileRecord = { ...f, id: uid(), name: `${f.name} (copy)`, createdAt: now, updatedAt: now, deletedAt: null, starred: 0 };
  await db.files.add(copy);
  return copy;
}

export async function toggleStar(id: string, starred: boolean) {
  await db.files.update(id, { starred: starred ? 1 : 0 });
}

export async function trashFile(id: string) {
  await db.files.update(id, { deletedAt: Date.now() });
}

export async function restoreFile(id: string) {
  await db.files.update(id, { deletedAt: null });
}

export async function deleteForever(id: string) {
  await db.versions.where("fileId").equals(id).delete();
  await db.files.delete(id);
}

export async function emptyTrash(owner: string) {
  const all = await db.files.where("owner").equals(owner).toArray();
  const dead = all.filter((f) => f.deletedAt);
  for (const f of dead) await deleteForever(f.id);
  return dead.length;
}

export async function moveFile(id: string, folderId: string | null) {
  await db.files.update(id, { folderId, updatedAt: Date.now() });
}

export async function listFiles(owner: string, kind: FileKind, opts?: { search?: string; folderId?: string | null; sort?: "updated" | "name" | "created" }) {
  const all = await db.files.where("owner").equals(owner).toArray();
  let rows = all.filter((f) => f.kind === kind && !f.deletedAt);
  if (opts?.folderId !== undefined) rows = rows.filter((f) => f.folderId === opts.folderId);
  if (opts?.search) {
    const q = opts.search.toLowerCase();
    rows = rows.filter((f) => f.name.toLowerCase().includes(q));
  }
  const sort = opts?.sort ?? "updated";
  rows.sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "created" ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt));
  return rows;
}

export async function listAllFiles(owner: string, opts?: { search?: string; sort?: "updated" | "name" | "created" }) {
  const docs = await listFiles(owner, "doc", opts);
  const sheets = await listFiles(owner, "sheet", opts);
  return [...docs, ...sheets].sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function listTrash(owner: string) {
  const all = await db.files.where("owner").equals(owner).toArray();
  return all.filter((f) => f.deletedAt).sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0));
}

/* folders */
export async function createFolder(owner: string, kind: FileKind, name: string) {
  const rec = { id: uid(), owner, kind, name: name.trim() || "New folder", createdAt: Date.now() };
  await db.folders.add(rec);
  return rec;
}
export async function listFolders(owner: string, kind: FileKind) {
  const rows = await db.folders.where("owner").equals(owner).toArray();
  return rows.filter((f) => f.kind === kind);
}
export async function renameFolder(id: string, name: string) {
  await db.folders.update(id, { name: name.trim() || "Folder" });
}
export async function deleteFolder(id: string) {
  const kids = await db.files.where("folderId").equals(id).toArray();
  for (const k of kids) await db.files.update(k.id, { folderId: null });
  await db.folders.delete(id);
}

/* versions */
export async function snapshotVersion(file: FileRecord, label: string) {
  const rec = { id: uid(), fileId: file.id, owner: file.owner, snapshot: file.content, label, createdAt: Date.now() };
  await db.versions.add(rec);
  const history = await db.versions.where("[fileId+createdAt]").between([file.id, 0], [file.id, Infinity]).toArray();
  if (history.length > 30) {
    const old = history.sort((a, b) => a.createdAt - b.createdAt).slice(0, history.length - 30);
    await db.versions.bulkDelete(old.map((v) => v.id));
  }
  return rec;
}
export async function listVersions(fileId: string) {
  const rows = await db.versions.where("[fileId+createdAt]").between([fileId, 0], [fileId, Infinity]).toArray();
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}
export async function restoreVersion(fileId: string, versionId: string) {
  const v = await db.versions.get(versionId);
  if (!v) return;
  await db.files.update(fileId, { content: v.snapshot, updatedAt: Date.now() });
}

/* purge trash older than 30 days */
export async function purgeOldTrash(owner: string) {
  const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
  const all = await db.files.where("owner").equals(owner).toArray();
  for (const f of all) if (f.deletedAt && f.deletedAt < cutoff) await deleteForever(f.id);
}

/* storage stats */
export async function storageStats(owner: string) {
  const all = await db.files.where("owner").equals(owner).toArray();
  const live = all.filter((f) => !f.deletedAt);
  const size = (f: FileRecord) => {
    try { return JSON.stringify(f.content).length; } catch { return 0; }
  };
  return {
    docs: live.filter((f) => f.kind === "doc").length,
    sheets: live.filter((f) => f.kind === "sheet").length,
    bytes: live.reduce((n, f) => n + size(f), 0),
    trash: all.filter((f) => f.deletedAt).length,
  };
}

/* full backup */
export async function exportAllData(owner: string): Promise<Blob> {
  const [files, folders] = await Promise.all([
    db.files.where("owner").equals(owner).toArray(),
    db.folders.where("owner").equals(owner).toArray(),
  ]);
  return new Blob([JSON.stringify({ app: "Pinelabs", version: 1, exportedAt: new Date().toISOString(), files, folders }, null, 2)], { type: "application/json" });
}

export async function importAllData(owner: string, json: string) {
  const data = JSON.parse(json);
  if (data.app !== "Pinelabs") throw new Error("Not a Pinelabs backup file.");
  const files: FileRecord[] = data.files ?? [];
  const folders = data.folders ?? [];
  const remap = new Map<string, string>();
  for (const f of folders) remap.set(f.id, uid());
  const now = Date.now();
  const newFiles: FileRecord[] = files.map((f) => ({
    ...f,
    id: uid(),
    owner,
    folderId: f.folderId ? (remap.get(f.folderId) ?? null) : null,
    createdAt: now, updatedAt: now, deletedAt: null,
  }));
  const newFolders = folders.map((f: FolderRecord) => ({ ...f, id: remap.get(f.id)!, owner }));
  await db.folders.bulkAdd(newFolders);
  await db.files.bulkAdd(newFiles);
  return newFiles.length;
}

/* default content factories */
export function blankDoc(): DocState {
  return {
    html: "<p><br></p>",
    settings: {
      orientation: "portrait", paper: "A4",
      margins: { top: 25, right: 25, bottom: 25, left: 25 },
      headerText: "", footerText: "", showHeader: false, showFooter: false, showPageNumbers: true,
      headerAlign: "center", footerAlign: "center",
      defaultDir: "ltr", defaultFont: "'Inter Variable', sans-serif", defaultFontSize: 16, lineSpacing: 1.3,
    },
  };
}

export function blankWorkbook(): Workbook {
  return {
    sheets: [emptySheet("Sheet1")],
    active: 0,
  };
}

export function emptySheet(name: string): SheetData {
  return {
    id: uid(), name,
    rows: 100, cols: 26,
    cells: {}, styles: [], rowH: {}, colW: {},
    merges: [], frozen: { r: 0, c: 0 },
    condFmt: [], charts: [], filter: null,
  };
}
