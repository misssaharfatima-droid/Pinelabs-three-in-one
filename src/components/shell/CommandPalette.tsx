"use client";
/* Ctrl+K command palette: search files + quick actions */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Sheet, Globe, LayoutTemplate, Moon, Sun, Plus, Search, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { listAllFiles } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { timeAgo } from "@/lib/utils";
import type { FileRecord } from "@/lib/types";

interface Action { id: string; label: string; icon: React.ReactNode; run: () => void }

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const { theme, toggle } = useTheme();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) { setQ(""); setSel(0); return; }
    setTimeout(() => inputRef.current?.focus(), 30);
    if (user) listAllFiles(user.id).then((f) => setFiles(f.slice(0, 30))).catch(() => {});
  }, [open, user]);

  const actions: Action[] = useMemo(() => [
    { id: "new-doc", label: "New document", icon: <Plus size={15} />, run: () => router.push("/docs?new=1") },
    { id: "new-sheet", label: "New spreadsheet", icon: <Plus size={15} />, run: () => router.push("/sheets?new=1") },
    { id: "wp", label: "Open WordPress workspace", icon: <Globe size={15} />, run: () => router.push("/wordpress") },
    { id: "tpl", label: "Browse templates", icon: <LayoutTemplate size={15} />, run: () => router.push("/templates") },
    { id: "trash", label: "Open trash", icon: <Trash2 size={15} />, run: () => router.push("/trash") },
    { id: "theme", label: theme === "dark" ? "Switch to light mode" : "Switch to dark mode", icon: theme === "dark" ? <Sun size={15} /> : <Moon size={15} />, run: toggle },
  ], [router, theme, toggle]);

  const ql = q.toLowerCase().trim();
  const matchedFiles = ql ? files.filter((f) => f.name.toLowerCase().includes(ql)).slice(0, 8) : files.slice(0, 6);
  const matchedActions = ql ? actions.filter((a) => a.label.toLowerCase().includes(ql)) : actions;
  const total = matchedFiles.length + matchedActions.length;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, total - 1)); }
      if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
      if (e.key === "Enter") {
        e.preventDefault();
        if (sel < matchedFiles.length) {
          const f = matchedFiles[sel];
          router.push(f.kind === "doc" ? `/docs/${f.id}` : `/sheets/${f.id}`);
        } else if (matchedActions[sel - matchedFiles.length]) {
          matchedActions[sel - matchedFiles.length].run();
        }
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, matchedFiles, matchedActions, sel, total, onClose, router]);

  if (!open) return null;
  let idx = -1;
  return (
    <div className="fixed inset-0 z-[250] flex items-start justify-center pt-[12vh] no-print" style={{ background: "rgba(6,18,12,0.45)", backdropFilter: "blur(3px)" }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="anim-pop menu-pop w-full max-w-[560px] overflow-hidden" style={{ boxShadow: "var(--shadow-float)" }}>
        <div className="flex items-center gap-2.5 border-b px-4 py-3">
          <Search size={16} className="text-ink3" />
          <input ref={inputRef} className="flex-1 bg-transparent text-[14px] outline-none placeholder:text-ink3" placeholder="Search files and commands…" value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} />
          <span className="kbd">ESC</span>
        </div>
        <div className="max-h-[380px] overflow-y-auto py-2">
          {matchedFiles.length > 0 && (
            <>
              <div className="px-4 pb-1 pt-1 text-[10.5px] font-bold uppercase tracking-wider text-ink3">Files</div>
              {matchedFiles.map((f) => {
                idx++;
                const active = idx === sel;
                return (
                  <button key={f.id} className={`menu-item ${active ? "bg-surface3" : ""}`} onClick={() => { router.push(f.kind === "doc" ? `/docs/${f.id}` : `/sheets/${f.id}`); onClose(); }}>
                    {f.kind === "doc" ? <FileText size={15} className="text-brand" /> : <Sheet size={15} className="text-info" />}
                    <span className="flex-1 truncate">{f.name}</span>
                    <span className="text-[11px] text-ink3">{timeAgo(f.updatedAt)}</span>
                  </button>
                );
              })}
            </>
          )}
          {matchedActions.length > 0 && (
            <>
              <div className="px-4 pb-1 pt-2 text-[10.5px] font-bold uppercase tracking-wider text-ink3">Actions</div>
              {matchedActions.map((a) => {
                idx++;
                const active = idx === sel;
                return (
                  <button key={a.id} className={`menu-item ${active ? "bg-surface3" : ""}`} onClick={() => { a.run(); onClose(); }}>
                    <span className="text-ink2">{a.icon}</span> {a.label}
                  </button>
                );
              })}
            </>
          )}
          {total === 0 && <div className="px-4 py-6 text-center text-[13px] text-ink3">No matches for “{q}”</div>}
        </div>
        <div className="border-t px-4 py-2 text-[11px] text-ink3">↑↓ navigate • Enter open • Esc close</div>
      </div>
    </div>
  );
}
