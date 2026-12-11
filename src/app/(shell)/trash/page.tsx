"use client";
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, RotateCcw, XCircle, FileText, Sheet as SheetIcon } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { listTrash, restoreFile, deleteForever, emptyTrash } from "@/lib/store";
import { useToast } from "@/lib/toast";
import { EmptyState, Modal } from "@/components/ui/bits";
import { formatDate } from "@/lib/utils";
import type { FileRecord } from "@/lib/types";

export default function TrashPage() {
  const { user } = useAuth();
  const router = useRouter();
  const { push } = useToast();
  const [items, setItems] = useState<FileRecord[]>([]);
  const [confirmEmpty, setConfirmEmpty] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) return;
    const t = await listTrash(user.id);
    setItems(t);
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-14">
        <EmptyState icon={<Trash2 size={26} />} title="Sign in to view trash" action={<button className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent("pinelabs:signin"))}>Sign in</button>} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[900px] px-6 py-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-[15px] font-bold">Trash</h2>
          <p className="text-[12px] text-ink3">Items are permanently deleted after 30 days.</p>
        </div>
        {items.length > 0 && <button className="btn btn-danger" onClick={() => setConfirmEmpty(true)}>Empty trash</button>}
      </div>
      {items.length === 0 ? (
        <EmptyState icon={<Trash2 size={26} />} title="Trash is empty" desc="Deleted files appear here for 30 days before automatic removal." />
      ) : (
        <div className="card overflow-hidden">
          {items.map((f) => (
            <div key={f.id} className="flex items-center gap-3 border-b px-4 py-3 last:border-0">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: "var(--surface-3)", color: f.kind === "doc" ? "var(--brand)" : "var(--info)" }}>
                {f.kind === "doc" ? <FileText size={16} /> : <SheetIcon size={16} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold">{f.name}</div>
                <div className="text-[11px] text-ink3">Deleted {formatDate(f.deletedAt ?? Date.now())}</div>
              </div>
              <button className="btn btn-soft !py-1.5" onClick={async () => { await restoreFile(f.id); push("success", "Restored"); refresh(); }}>
                <RotateCcw size={13} /> Restore
              </button>
              <button className="icon-btn" onClick={async () => { await deleteForever(f.id); push("info", "Deleted permanently"); refresh(); }} title="Delete forever">
                <XCircle size={16} className="text-danger" />
              </button>
            </div>
          ))}
        </div>
      )}
      <Modal open={confirmEmpty} onClose={() => setConfirmEmpty(false)} title="Empty trash?" footer={
        <>
          <button className="btn btn-ghost" onClick={() => setConfirmEmpty(false)}>Cancel</button>
          <button className="btn btn-danger" onClick={async () => { const n = await emptyTrash(user.id); setConfirmEmpty(false); push("info", `Deleted ${n} item${n === 1 ? "" : "s"} forever`); refresh(); }}>Delete everything</button>
        </>
      }>
        <p className="text-[13px] text-ink2">All {items.length} items will be permanently deleted. This cannot be undone.</p>
      </Modal>
    </div>
  );
}
