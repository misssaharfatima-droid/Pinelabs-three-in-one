import Dexie, { type EntityTable } from "dexie";
import type { Account, FileRecord, FolderRecord, VersionRecord, WpSite } from "./types";

interface KV { key: string; value: unknown }

const db = new Dexie("PinelabsDB") as Dexie & {
  accounts: EntityTable<Account, "id">;
  files: EntityTable<FileRecord, "id">;
  folders: EntityTable<FolderRecord, "id">;
  versions: EntityTable<VersionRecord, "id">;
  sites: EntityTable<WpSite, "id">;
  kv: EntityTable<KV, "key">;
};

db.version(1).stores({
  accounts: "id, email",
  files: "id, owner, kind, updatedAt, deletedAt, folderId, [owner+kind], [owner+deletedAt], [owner+kind+deletedAt]",
  folders: "id, owner, kind",
  versions: "id, fileId, [fileId+createdAt]",
  sites: "id, owner",
  kv: "key",
});

export default db;

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
