"use client";
/* Small shared UI primitives */
import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cx } from "@/lib/utils";

export function Modal({ open, onClose, title, children, wide, footer }: {
  open: boolean; onClose: () => void; title?: React.ReactNode; children: React.ReactNode; wide?: boolean; footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 no-print" style={{ background: "rgba(6,18,12,0.45)", backdropFilter: "blur(3px)" }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={cx("anim-pop menu-pop flex max-h-[90vh] w-full flex-col", wide ? "max-w-2xl" : "max-w-md")} role="dialog" aria-modal>
        <div className="flex items-center justify-between border-b px-5 py-3.5">
          <div className="text-[15px] font-semibold">{title}</div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Dropdown({ button, children, align = "left", width }: {
  button: (open: boolean) => React.ReactNode; children: React.ReactNode | ((close: () => void) => React.ReactNode); align?: "left" | "right"; width?: number;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{button(open)}</div>
      {open && (
        <div className={cx("menu-pop anim-pop absolute z-[120] mt-1.5 py-1.5", align === "right" ? "right-0" : "left-0")} style={{ width: width ?? 220 }} onClick={(e) => e.stopPropagation()}>
          {typeof children === "function" ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
}

export function Tip({ label, children, side = "bottom" }: { label: string; children: React.ReactNode; side?: "bottom" | "top" }) {
  return (
    <span className="has-tip relative inline-flex">
      {children}
      <span className={cx("tooltip", side === "bottom" ? "top-[calc(100%+5px)] left-1/2 -translate-x-1/2" : "bottom-[calc(100%+5px)] left-1/2 -translate-x-1/2")}>{label}</span>
    </span>
  );
}

export function EmptyState({ icon, title, desc, action }: { icon: React.ReactNode; title: string; desc?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}>{icon}</div>
      <div className="text-[15px] font-semibold">{title}</div>
      {desc && <div className="mt-1 max-w-sm text-[13px] leading-relaxed text-ink3">{desc}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="spin" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  );
}

export function ProgressBar({ pct, label }: { pct: number; label?: string }) {
  return (
    <div>
      {label && <div className="mb-1.5 text-[12px] font-medium text-ink2">{label}</div>}
      <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--surface-3)" }}>
        <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(3, Math.min(100, pct))}%`, background: "var(--brand)" }} />
      </div>
    </div>
  );
}
