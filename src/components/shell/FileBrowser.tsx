"use client";
/* Shared file browser for Documents / Spreadsheets lists */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText, Sheet as SheetIcon, Search, ArrowUpDown, Grid2x2, List, Plus, Star,
  Trash2, Copy, Pencil, FolderPlus, Folder, ChevronLeft, Download, MoreVertical, Loader2, FolderInput,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import {
  listFiles, listFolders, createFolder, renameFolder, deleteFolder, trashFile, renameFile,
  duplicateFile, toggleStar, moveFile, createFile, blankDoc, blankWorkbook,
} from "@/lib/store";
import { blankTemplate } from "@/lib/doc-templates";
import { useToast } from "@/lib/toast";
import { timeAgo, cx } from "@/lib/utils";
import { Dropdown, EmptyState, Modal } from "@/components/ui/bits";
import type { FileKind, FileRecord } from "@/lib/types";

export function FileBrowser({ kind }: { kind: FileKind }) {
  const { user } = useAuth();
  const router = useRouter();
  const { push } = useToast();
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [folders, setFolders] = useState<Array<{ id: string; name: string }>>([]);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"updated" | "name" | "created">("updated");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [loading, setLoading] = useState(true);
  const [renameTarget, setRenameTarget] = useState<FileRecord | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [moveTarget, setMoveTarget] = useState<FileRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [f, fo] = await Promise.all([
        listFiles(user.id, kind, { search, sort, folderId }),
        listFolders(user.id, kind),
      ]);
      setFiles(f);
      setFolders(fo);
    } finally {
      setLoading(false);
    }
  }, [user, kind, search, sort, folderId]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("new") === "1" && !creating) {
      create().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const create = async () => {
    if (!user) return;
    setCreating(true);
    try {
      const rec = await createFile(user.id, kind, kind === "doc" ? "Untitled document" : "Untitled spreadsheet", kind === "doc" ? blankTemplate() : blankWorkbook(), folderId);
      router.push(kind === "doc" ? `/docs/${rec.id}` : `/sheets/${rec.id}`);
    } finally {
      setCreating(false);
    }
  };

  const Icon = kind === "doc" ? FileText : SheetIcon;
  const label = kind === "doc" ? "document" : "spreadsheet";
  const accent = kind === "doc" ? "var(--brand)" : "var(--info)";

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-14 text-center">
        <EmptyState icon={<Icon size={26} />} title={`Sign in to see your ${label}s`} desc="Files are stored privately per account on this device." action={<button className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent("pinelabs:signin"))}>Sign in</button>} />
      </div>
    );
  }

  const folder = folders.find((f) => f.id === folderId);

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-5">
      {/* toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-[260px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink3" />
          <input ref={inputRef} className="input pl-8" placeholder={`Search ${label}s…`} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Dropdown
          width={190}
          button={() => <button className="btn btn-outline !py-[7px]"><ArrowUpDown size={14} /> Sort: {sort === "updated" ? "Recent" : sort === "name" ? "Name" : "Created"}</button>}
        >
          {(close) => (
            <>
              {(["updated", "name", "created"] as const).map((s) => (
                <button key={s} className="menu-item" onClick={() => { setSort(s); close(); }}>
                  {s === "updated" ? "Recently updated" : s === "name" ? "Name (A–Z)" : "Date created"}
                </button>
              ))}
            </>
          )}
        </Dropdown>
        <div className="flex overflow-hidden rounded-lg border" style={{ borderColor: "var(--border-strong)" }}>
          <button className={cx("flex h-[33px] w-9 items-center justify-center", view === "grid" ? "bg-surface3 text-ink" : "text-ink3")} onClick={() => setView("grid")} aria-label="Grid view"><Grid2x2 size={15} /></button>
          <button className={cx("flex h-[33px] w-9 items-center justify-center", view === "list" ? "bg-surface3 text-ink" : "text-ink3")} onClick={() => setView("list")} aria-label="List view"><List size={15} /></button>
        </div>
        <div className="ml-auto flex gap-2">
          <Dropdown
            width={200}
            button={() => <button className="btn btn-outline !py-[7px]"><FolderPlus size={14} /> Folder</button>}
          >
            {(close) => (
              <>
                <button className="menu-item" onClick={() => { close(); setNewFolderOpen(true); }}><FolderPlus size={14} /> New folder…</button>
                {folders.length > 0 && <div className="menu-sep" />}
                {folders.map((f) => (
                  <button key={f.id} className="menu-item" onClick={() => { close(); setFolderId(f.id); }}><Folder size={14} className="text-ink3" /> {f.name}</button>
                ))}
              </>
            )}
          </Dropdown>
          <button className="btn btn-primary" onClick={create} disabled={creating}>
            {creating ? <Loader2 size={14} className="spin" /> : <Plus size={15} />} New {label === "document" ? "Document" : "Spreadsheet"}
          </button>
        </div>
      </div>

      {/* breadcrumb */}
      {folderId ? (
        <div className="mb-3 flex items-center gap-2 text-[13px]">
          <button className="btn btn-ghost !py-1" onClick={() => setFolderId(null)}><ChevronLeft size={14} /> All {label}s</button>
          <Folder size={14} className="text-ink3" />
          <span className="font-semibold">{folder?.name}</span>
          <Dropdown width={170} button={() => <button className="icon-btn" aria-label="Folder options"><MoreVertical size={14} /></button>}>
            {(close) => (
              <>
                <button className="menu-item" onClick={() => { close(); if (folder) { setFolderName(folder.name); setNewFolderOpen(true); setFolderId(null); setTimeout(() => setFolderId(folder.id), 0); } }}><Pencil size={14} /> Rename folder</button>
                <button className="menu-item danger" onClick={async () => { close(); if (folder) { await deleteFolder(folder.id); push("info", "Folder deleted", "Files were moved back to All files."); refresh(); } }}><Trash2 size={14} /> Delete folder</button>
              </>
            )}
          </Dropdown>
        </div>
      ) : null}

      {/* content */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-[120px]" />)}
        </div>
      ) : files.length === 0 ? (
        <EmptyState
          icon={<Icon size={26} />}
          title={search ? `No ${label}s match “${search}”` : folderId ? "This folder is empty" : `No ${label}s yet`}
          desc={search ? "Try a different search term." : `Create your first ${label}${kind === "doc" ? "" : ", or start from a template."}`}
          action={<button className="btn btn-primary" onClick={create}><Plus size={15} /> New {label === "document" ? "Document" : "Spreadsheet"}</button>}
        />
      ) : view === "grid" ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
          {files.map((f) => (
            <div key={f.id} className="card group relative cursor-pointer p-3 transition-all hover:border-brand hover:shadow-pop" onClick={() => router.push(kind === "doc" ? `/docs/${f.id}` : `/sheets/${f.id}`)}>
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: kind === "doc" ? "var(--brand-soft)" : "#E8F1FB", color: accent }}>
                  <Icon size={19} />
                </span>
                <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                  <button className="icon-btn !h-7 !w-7" onClick={(e) => { e.stopPropagation(); setRenameTarget(f); setRenameVal(f.name); }} title="Rename"><Pencil size={13} /></button>
                  <button className="icon-btn !h-7 !w-7" onClick={async (e) => { e.stopPropagation(); await duplicateFile(f.id); push("success", "Copy created"); refresh(); }} title="Duplicate"><Copy size={13} /></button>
                  <Dropdown width={190} button={() => <button className="icon-btn !h-7 !w-7" aria-label="More"><MoreVertical size={13} /></button>} align="right">
                    {(close) => (
                      <div onClick={(e) => e.stopPropagation()}>
                        <button className="menu-item" onClick={async () => { close(); await toggleStar(f.id, !f.starred); refresh(); }}><Star size={14} className={f.starred ? "text-gold" : ""} /> {f.starred ? "Unstar" : "Star"}</button>
                        <button className="menu-item" onClick={() => { close(); setMoveTarget(f); }}><FolderInput size={14} /> Move to folder…</button>
                        <div className="menu-sep" />
                        <button className="menu-item danger" onClick={async () => { close(); await trashFile(f.id); push("info", "Moved to trash", "Restore it within 30 days from Trash."); refresh(); }}><Trash2 size={14} /> Move to trash</button>
                      </div>
                    )}
                  </Dropdown>
                </div>
              </div>
              {f.starred ? <Star size={12} className="absolute right-3 top-12 text-gold" fill="currentColor" /> : null}
              <div className="mt-2.5 truncate text-[13px] font-semibold" title={f.name}>{f.name}</div>
              <div className="mt-0.5 text-[11px] text-ink3">{timeAgo(f.updatedAt)}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="grid grid-cols-[1fr_110px_92px_40px] items-center gap-2 border-b px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-ink3">
            <span>Name</span><span>Updated</span><span>Starred</span><span />
          </div>
          {files.map((f) => (
            <div key={f.id} className="group grid grid-cols-[1fr_110px_92px_40px] items-center gap-2 border-b px-4 py-2.5 text-[13px] transition-colors last:border-0 hover:bg-surface2" onClick={() => router.push(kind === "doc" ? `/docs/${f.id}` : `/sheets/${f.id}`)}>
              <span className="flex min-w-0 cursor-pointer items-center gap-2.5">
                <Icon size={16} style={{ color: accent }} />
                <span className="truncate font-medium">{f.name}</span>
              </span>
              <span className="text-[12px] text-ink3">{timeAgo(f.updatedAt)}</span>
              <span>{f.starred ? <Star size={13} className="text-gold" fill="currentColor" /> : <span className="text-[11px] text-ink3">—</span>}</span>
              <Dropdown align="right" width={190} button={() => <button className="icon-btn" aria-label="More" onClick={(e) => e.stopPropagation()}><MoreVertical size={14} /></button>}>
                {(close) => (
                  <div onClick={(e) => e.stopPropagation()}>
                    <button className="menu-item" onClick={async () => { close(); setRenameTarget(f); setRenameVal(f.name); }}><Pencil size={14} /> Rename</button>
                    <button className="menu-item" onClick={async () => { close(); await duplicateFile(f.id); push("success", "Copy created"); refresh(); }}><Copy size={14} /> Duplicate</button>
                    <button className="menu-item" onClick={async () => { close(); await toggleStar(f.id, !f.starred); refresh(); }}><Star size={14} /> {f.starred ? "Unstar" : "Star"}</button>
                    <button className="menu-item" onClick={() => { close(); setMoveTarget(f); }}><FolderInput size={14} /> Move to folder…</button>
                    <div className="menu-sep" />
                    <button className="menu-item danger" onClick={async () => { close(); await trashFile(f.id); push("info", "Moved to trash"); refresh(); }}><Trash2 size={14} /> Move to trash</button>
                  </div>
                )}
              </Dropdown>
            </div>
          ))}
        </div>
      )}

      {/* rename modal */}
      <Modal open={!!renameTarget} onClose={() => setRenameTarget(null)} title="Rename" footer={
        <>
          <button className="btn btn-ghost" onClick={() => setRenameTarget(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={async () => { if (renameTarget) { await renameFile(renameTarget.id, renameVal); setRenameTarget(null); push("success", "Renamed"); refresh(); } }}>Save</button>
        </>
      }>
        <input className="input" value={renameVal} onChange={(e) => setRenameVal(e.target.value)} autoFocus onKeyDown={(e) => { if (e.key === "Enter" && renameTarget) { renameFile(renameTarget.id, renameVal).then(() => { setRenameTarget(null); refresh(); }); } }} />
      </Modal>

      {/* new/rename folder modal */}
      <Modal open={newFolderOpen} onClose={() => { setNewFolderOpen(false); setFolderName(""); }} title="Folder" footer={
        <>
          <button className="btn btn-ghost" onClick={() => { setNewFolderOpen(false); setFolderName(""); }}>Cancel</button>
          <button className="btn btn-primary" onClick={async () => {
            if (!user) return;
            const editing = folderId && folderName && folders.find((f) => f.id === folderId)?.name === undefined;
            const existing = folderName && folders.find((f) => f.name === folderName);
            if (existing) { await renameFolder(existing.id, folderName); } else { await createFolder(user.id, kind, folderName || "New folder"); }
            setNewFolderOpen(false); setFolderName(""); refresh();
          }}>Save</button>
        </>
      }>
        <input className="input" placeholder="Folder name" value={folderName} onChange={(e) => setFolderName(e.target.value)} autoFocus />
      </Modal>

      {/* move modal */}
      <Modal open={!!moveTarget} onClose={() => setMoveTarget(null)} title="Move to folder" footer={<button className="btn btn-ghost" onClick={() => setMoveTarget(null)}>Cancel</button>}>
        <div className="flex flex-col gap-1">
          <button className="menu-item" onClick={async () => { if (moveTarget) { await moveFile(moveTarget.id, null); setMoveTarget(null); push("success", "Moved"); refresh(); } }}>
            <ChevronLeft size={14} /> All {label}s (no folder)
          </button>
          {folders.map((f) => (
            <button key={f.id} className="menu-item" onClick={async () => { if (moveTarget) { await moveFile(moveTarget.id, f.id); setMoveTarget(null); push("success", `Moved to “${f.name}”`); refresh(); } }}>
              <Folder size={14} className="text-ink3" /> {f.name}
            </button>
          ))}
          {folders.length === 0 && <div className="px-3 py-3 text-[12.5px] text-ink3">No folders yet — create one from the toolbar first.</div>}
        </div>
      </Modal>
    </div>
  );
}

export function downloadFileIcon(kind: FileKind) {
  return kind === "doc" ? <Download size={14} /> : null;
}
