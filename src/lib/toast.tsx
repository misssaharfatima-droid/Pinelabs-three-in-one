"use client";
/* Lightweight toast notification system */
import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { CheckCircle2, Info, X, AlertTriangle, XCircle } from "lucide-react";
import { cx } from "./utils";

type ToastKind = "success" | "error" | "info" | "warn";
interface Toast { id: number; kind: ToastKind; title: string; msg?: string }

const Ctx = createContext<{ push: (kind: ToastKind, title: string, msg?: string) => void }>({ push: () => {} });
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(1);
  const push = useCallback((kind: ToastKind, title: string, msg?: string) => {
    const id = idRef.current++;
    setToasts((t) => [...t.slice(-4), { id, kind, title, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 6500 : 4200);
  }, []);
  const close = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));

  return (
    <Ctx.Provider value={{ push }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[999] flex w-[330px] flex-col gap-2 no-print">
        {toasts.map((t) => (
          <div key={t.id} className="anim-slide menu-pop flex items-start gap-2.5 px-3 py-2.5" style={{ boxShadow: "var(--shadow-lg)" }}>
            {t.kind === "success" && <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-brand" />}
            {t.kind === "info" && <Info size={17} className="mt-0.5 shrink-0 text-info" />}
            {t.kind === "warn" && <AlertTriangle size={17} className="mt-0.5 shrink-0 text-warn" />}
            {t.kind === "error" && <XCircle size={17} className="mt-0.5 shrink-0 text-danger" />}
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold leading-tight">{t.title}</div>
              {t.msg && <div className="mt-0.5 text-[12px] leading-snug text-ink2">{t.msg}</div>}
            </div>
            <button className="icon-btn !h-6 !w-6 shrink-0" onClick={() => close(t.id)} aria-label="Dismiss">
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const toast = {
  ok: (title: string, msg?: string) => pushRef?.("success", title, msg),
  err: (title: string, msg?: string) => pushRef?.("error", title, msg),
  info: (title: string, msg?: string) => pushRef?.("info", title, msg),
  warn: (title: string, msg?: string) => pushRef?.("warn", title, msg),
};
let pushRef: ((k: ToastKind, t: string, m?: string) => void) | null = null;
export function BindToast({ children }: { children: React.ReactNode }) {
  const { push } = useToast();
  pushRef = push;
  return <>{children}</>;
}
