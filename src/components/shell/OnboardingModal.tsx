"use client";
/* First-run onboarding tour (4 steps) */
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Table2, Globe, Sparkles, ArrowRight, Check } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { createFile } from "@/lib/store";
import { buildDocTemplate } from "@/lib/doc-templates";
import { attendanceSheet } from "@/lib/sheet/templates";
import { useToast } from "@/lib/toast";

const KEY = "pinelabs.onboarded";

const STEPS = [
  {
    icon: <FileText size={22} />,
    title: "Write documents — in Urdu & English",
    body: "The word processor includes Jameel Noori Nastaleeq, Noto Nastaliq, Mehr Nastaliq and Naskh fonts, full RTL editing and an InPage-style phonetic keyboard. Export to DOCX, PDF, HTML, RTF or TXT.",
  },
  {
    icon: <Table2 size={22} />,
    title: "Crunch numbers in spreadsheets",
    body: "Formulas, multiple sheets, merge & freeze, conditional formatting, charts and one-click XLSX/CSV import & export. Start from ready-made attendance, result, fee and payroll templates.",
  },
  {
    icon: <Globe size={22} />,
    title: "Manage WordPress sites",
    body: "Connect your existing WordPress websites securely with Application Passwords. Write, schedule and publish posts & pages, upload media, and moderate comments — from one dashboard.",
  },
  {
    icon: <Sparkles size={22} />,
    title: "Everything saves itself",
    body: "Files live in this browser (private to your account) with autosave, version history and a 30-day trash. Press Ctrl+K anytime to search. Let's set you up with sample files!",
  },
];

export function OnboardingModal() {
  const { user } = useAuth();
  const router = useRouter();
  const { push } = useToast();
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || user.guest) return;
    if (!localStorage.getItem(KEY)) setShow(true);
  }, [user]);

  const finish = async (withSamples: boolean) => {
    localStorage.setItem(KEY, "1");
    setShow(false);
    if (withSamples && user && !user.guest) {
      setBusy(true);
      try {
        await createFile(user.id, "doc", "Welcome to Pinelabs", buildDocTemplate("tour"));
        await createFile(user.id, "doc", "اردو نمونہ تحریر", buildDocTemplate("urdu-essay"));
        await createFile(user.id, "sheet", "Attendance Register (sample)", attendanceSheet());
        push("success", "Sample files created", "Find them under Documents and Spreadsheets.");
      } catch {
        push("warn", "Could not create samples");
      } finally {
        setBusy(false);
      }
    }
    router.refresh();
  };

  if (!show) return null;
  const s = STEPS[step];
  return (
    <div className="fixed inset-0 z-[280] flex items-center justify-center p-4 no-print" style={{ background: "rgba(6,18,12,0.5)", backdropFilter: "blur(4px)" }}>
      <div className="anim-pop menu-pop w-full max-w-[460px] overflow-hidden">
        <div className="grad-brand flex items-center gap-3 px-6 py-5 text-white">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">{s.icon}</span>
          <div>
            <div className="text-[15px] font-bold">{s.title}</div>
            <div className="text-[11px] text-white/70">Step {step + 1} of {STEPS.length}</div>
          </div>
        </div>
        <div className="px-6 py-5">
          <p className="text-[13.5px] leading-relaxed text-ink2">{s.body}</p>
          <div className="mt-4 flex items-center gap-1.5">
            {STEPS.map((_, i) => (
              <span key={i} className="h-1.5 rounded-full transition-all" style={{ width: i === step ? 22 : 8, background: i <= step ? "var(--brand)" : "var(--surface-3)" }} />
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between">
            <button className="btn btn-ghost text-[12px]" onClick={() => finish(false)}>Skip</button>
            <div className="flex gap-2">
              {step === STEPS.length - 1 && (
                <button className="btn btn-outline" disabled={busy} onClick={() => finish(true)}>
                  {busy ? "Creating…" : <><Check size={14} /> Create sample files</>}
                </button>
              )}
              {step < STEPS.length - 1 ? (
                <button className="btn btn-primary" onClick={() => setStep((x) => x + 1)}>Next <ArrowRight size={14} /></button>
              ) : (
                <button className="btn btn-primary" onClick={() => finish(false)}>Start working</button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
