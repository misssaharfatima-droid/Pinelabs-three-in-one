"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Table2, Sparkles, Loader2, Globe } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { createFile } from "@/lib/store";
import { DOC_TEMPLATES, buildDocTemplate } from "@/lib/doc-templates";
import { SHEET_TEMPLATES } from "@/lib/sheet/templates";
import { useToast } from "@/lib/toast";
import { EmptyState } from "@/components/ui/bits";

export default function TemplatesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const { push } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const useDocTemplate = async (id: string, name: string) => {
    if (!user) { window.dispatchEvent(new CustomEvent("pinelabs:signin")); return; }
    setBusy(id);
    try {
      const doc = buildDocTemplate(id);
      const rec = await createFile(user.id, "doc", name, doc);
      router.push(`/docs/${rec.id}`);
    } finally {
      setBusy(null);
    }
  };

  const useSheetTemplate = async (t: { id: string; name: string; build: () => unknown }) => {
    if (!user) { window.dispatchEvent(new CustomEvent("pinelabs:signin")); return; }
    setBusy(t.id);
    try {
      const rec = await createFile(user.id, "sheet", t.name, t.build());
      router.push(`/sheets/${rec.id}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-6">
      <div className="mb-1 flex items-center gap-2">
        <Sparkles size={17} className="text-gold" />
        <h2 className="text-[17px] font-bold">Templates</h2>
      </div>
      <p className="mb-5 text-[13px] text-ink3">Professionally designed starting points — every template opens fully editable.</p>

      {!user && (
        <div className="mb-5 rounded-xl border px-4 py-3 text-[12.5px]" style={{ borderColor: "var(--border)", background: "var(--brand-soft)", color: "var(--brand)" }}>
          Sign in first — templates are saved into your personal workspace.
        </div>
      )}

      <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold"><FileText size={15} className="text-brand" /> Documents</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {DOC_TEMPLATES.map((t) => (
          <button key={t.id} className="card group p-4 text-left transition-all hover:border-brand hover:shadow-pop" onClick={() => useDocTemplate(t.id, t.name)} disabled={busy === t.id}>
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-lg" style={{ background: t.badge === "UR" ? "var(--gold-soft)" : "var(--brand-soft)", color: t.badge === "UR" ? "var(--gold)" : "var(--brand)", fontFamily: t.badge === "UR" ? "'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif" : undefined, fontSize: t.badge === "UR" ? 13 : undefined }}>
                {t.preview}
              </span>
              {busy === t.id ? <Loader2 size={15} className="spin text-ink3" /> : (
                <span className="chip !text-[10px]" style={t.badge === "UR" ? { background: "var(--gold-soft)", color: "var(--gold)" } : {}}>{t.badge === "UR" ? "اردو RTL" : t.badge === "★" ? "Featured" : "EN"}</span>
              )}
            </div>
            <div className="mt-2.5 text-[13.5px] font-bold" dir={t.badge === "UR" ? "rtl" : "ltr"} style={t.badge === "UR" ? { fontFamily: "'Jameel Noori Nastaleeq','Noto Nastaliq Urdu',serif", fontSize: 15 } : undefined}>{t.name}</div>
            <div className="mt-1 text-[12px] leading-relaxed text-ink3" dir={t.badge === "UR" ? "rtl" : "ltr"}>{t.desc}</div>
          </button>
        ))}
      </div>

      <h3 className="mb-3 mt-7 flex items-center gap-2 text-[14px] font-bold"><Table2 size={15} className="text-info" /> Spreadsheets</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SHEET_TEMPLATES.map((t) => (
          <button key={t.id} className="card group p-4 text-left transition-all hover:border-brand hover:shadow-pop" onClick={() => useSheetTemplate(t)} disabled={busy === t.id}>
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-lg" style={{ background: "#E8F1FB", color: "var(--info)" }}><Table2 size={17} /></span>
              {busy === t.id ? <Loader2 size={15} className="spin text-ink3" /> : <span className="chip !text-[10px]">Formulas ready</span>}
            </div>
            <div className="mt-2.5 text-[13.5px] font-bold">{t.name}</div>
            <div className="mt-1 text-[12px] leading-relaxed text-ink3">{t.desc}</div>
          </button>
        ))}
      </div>

      <h3 className="mb-3 mt-7 flex items-center gap-2 text-[14px] font-bold"><Globe size={15} className="text-warn" /> WordPress</h3>
      <div className="card p-4 text-[12.5px] text-ink2">
        WordPress content lives on your site — connect a website in the <button className="font-semibold text-brand underline" onClick={() => router.push("/wordpress")}>WordPress workspace</button> and draft posts from there.
      </div>

      {!user && (
        <div className="mt-8">
          <EmptyState icon={<Sparkles size={22} />} title="" desc="" />
        </div>
      )}
      <div className="h-4" />
    </div>
  );
}
