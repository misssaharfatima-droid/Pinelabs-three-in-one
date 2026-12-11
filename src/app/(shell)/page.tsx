"use client";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileText, Sheet as SheetIcon, Globe, LayoutTemplate, Plus, Clock, ChevronRight,
  FileSpreadsheet, Database, Trash2, Sparkles, Loader2, X, ArrowRight, Languages, Table2,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { storageStats, listAllFiles, createFile, blankDoc, blankWorkbook, purgeOldTrash } from "@/lib/store";
import { blankTemplate } from "@/lib/doc-templates";
import { SHEET_TEMPLATES } from "@/lib/sheet/templates";
import { formatBytes, timeAgo, cx } from "@/lib/utils";
import { useToast } from "@/lib/toast";
import type { FileRecord } from "@/lib/types";
import { OnboardingModal } from "@/components/shell/OnboardingModal";

export default function DashboardPage() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const { push } = useToast();
  const [stats, setStats] = useState<{ docs: number; sheets: number; bytes: number; trash: number } | null>(null);
  const [recent, setRecent] = useState<FileRecord[]>([]);
  const [creating, setCreating] = useState<"doc" | "sheet" | null>(null);

  useEffect(() => {
    if (!user) { setStats(null); setRecent([]); return; }
    storageStats(user.id).then(setStats).catch(() => {});
    purgeOldTrash(user.id).catch(() => {});
    listAllFiles(user.id).then((f) => setRecent(f.slice(0, 8))).catch(() => {});
  }, [user]);

  const create = async (kind: "doc" | "sheet") => {
    if (!user) return;
    setCreating(kind);
    try {
      const rec = await createFile(user.id, kind, kind === "doc" ? "Untitled document" : "Untitled spreadsheet", kind === "doc" ? blankTemplate() : blankWorkbook());
      router.push(kind === "doc" ? `/docs/${rec.id}` : `/sheets/${rec.id}`);
    } finally {
      setCreating(null);
    }
  };

  const hourGreeting = useMemo(() => {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  }, []);

  if (!ready) return <div className="flex h-full items-center justify-center"><Loader2 className="spin text-brand" size={24} /></div>;

  if (!user) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center px-6 py-16 text-center">
        <div className="mb-5 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/pinehills-logo.png" alt="Pine Hills" className="h-14 w-14 rounded-xl bg-white object-contain p-1 shadow-card" />
          <div className="text-left">
            <div className="text-[24px] font-extrabold tracking-tight text-brand">PINELABS</div>
            <div className="text-[12px] text-ink3">Three-in-One Office Suite</div>
          </div>
        </div>
        <h1 className="text-balance text-[28px] font-extrabold leading-tight">Word processing with real Urdu Nastaliq, spreadsheets, and WordPress — one beautiful suite.</h1>
        <p className="mt-3 max-w-lg text-[14px] leading-relaxed text-ink2">
          Documents save automatically on this device. Create a free account (stored locally, hashed) or continue as a guest to start working immediately.
        </p>
        <div className="mt-6 flex gap-3">
          <button className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent("pinelabs:signin"))}>Sign in / Create account</button>
          <button className="btn btn-outline" onClick={() => router.push("/help")}>Learn more</button>
        </div>
        <div className="mt-10 grid w-full grid-cols-1 gap-3 text-left sm:grid-cols-3">
          {[
            { icon: <FileText size={18} />, t: "InPage-style Urdu", d: "Jameel Noori Nastaleeq & friends, RTL, phonetic keyboard, DOCX/PDF export." },
            { icon: <Table2 size={18} />, t: "Excel-style sheets", d: "Formulas, charts, conditional formatting, XLSX/CSV import & export." },
            { icon: <Globe size={18} />, t: "WordPress workspace", d: "Connect your sites with Application Passwords; write, schedule & publish." },
          ].map((c) => (
            <div key={c.t} className="card p-4">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}>{c.icon}</div>
              <div className="text-[13.5px] font-bold">{c.t}</div>
              <div className="mt-1 text-[12px] leading-relaxed text-ink3">{c.d}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-6">
      <OnboardingModal />

      {/* hero */}
      <div className="grad-brand anim-fade relative overflow-hidden rounded-2xl px-7 py-6 text-white shadow-float">
        <div className="absolute right-6 top-6 hidden opacity-90 md:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/pinehills-logo.png" alt="" className="h-16 w-16 rounded-xl bg-white/95 object-contain p-1" />
        </div>
        <div className="max-w-[640px]">
          <div className="text-[12px] font-medium text-white/70">{hourGreeting},</div>
          <div className="text-[24px] font-extrabold tracking-tight">{user.name} 🌲</div>
          <p className="mt-1 text-[13px] text-white/80">Your workspace is ready — pick a module or continue where you left off.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn bg-white text-[13px] font-semibold text-[#0a5c40] hover:bg-white/90" onClick={() => create("doc")}>
              {creating === "doc" ? <Loader2 size={14} className="spin" /> : <FileText size={15} />} New Document
            </button>
            <button className="btn bg-white/15 text-[13px] font-semibold text-white hover:bg-white/25" onClick={() => create("sheet")}>
              {creating === "sheet" ? <Loader2 size={14} className="spin" /> : <FileSpreadsheet size={15} />} New Spreadsheet
            </button>
            <button className="btn bg-white/15 text-[13px] font-semibold text-white hover:bg-white/25" onClick={() => router.push("/wordpress")}>
              <Globe size={15} /> WordPress
            </button>
          </div>
        </div>
      </div>

      {/* stats */}
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Documents", value: stats?.docs ?? 0, icon: <FileText size={16} />, color: "var(--brand)" },
          { label: "Spreadsheets", value: stats?.sheets ?? 0, icon: <SheetIcon size={16} />, color: "var(--info)" },
          { label: "Storage used", value: formatBytes(stats?.bytes ?? 0), icon: <Database size={16} />, color: "var(--gold)" },
          { label: "In trash", value: stats?.trash ?? 0, icon: <Trash2 size={16} />, color: "var(--danger)" },
        ].map((s) => (
          <div key={s.label} className="card flex items-center gap-3 p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: "var(--surface-3)", color: s.color }}>{s.icon}</span>
            <div>
              <div className="stat-num text-[19px] font-bold leading-none">{s.value}</div>
              <div className="mt-1 text-[11.5px] text-ink3">{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* recent */}
      <div className="card mt-5 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-[14px] font-bold"><Clock size={15} className="text-ink3" /> Recent files</h2>
          <div className="flex gap-1.5">
            <button className="btn btn-ghost !py-1.5 text-[12px]" onClick={() => router.push("/docs")}>Documents <ChevronRight size={13} /></button>
            <button className="btn btn-ghost !py-1.5 text-[12px]" onClick={() => router.push("/sheets")}>Spreadsheets <ChevronRight size={13} /></button>
          </div>
        </div>
        {recent.length === 0 ? (
          <div className="rounded-xl border border-dashed px-4 py-8 text-center text-[13px] text-ink3" style={{ borderColor: "var(--border-strong)" }}>
            No files yet — create your first document or spreadsheet above, or pick a template.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recent.map((f) => (
              <button key={f.id} className="flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all hover:border-brand hover:shadow-pop" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }} onClick={() => router.push(f.kind === "doc" ? `/docs/${f.id}` : `/sheets/${f.id}`)}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: f.kind === "doc" ? "var(--brand-soft)" : "#E8F1FB", color: f.kind === "doc" ? "var(--brand)" : "var(--info)" }}>
                  {f.kind === "doc" ? <FileText size={16} /> : <SheetIcon size={16} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{f.name}</span>
                  <span className="block text-[11px] text-ink3">{timeAgo(f.updatedAt)}</span>
                </span>
                <ChevronRight size={15} className="text-ink3" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* modules */}
      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        {[
          { href: "/docs", icon: <FileText size={18} />, title: "Word Processor", desc: "Rich documents, headers & footers, page breaks, tables, images — and complete InPage-style Urdu with bundled Nastaliq fonts, RTL editing and a phonetic keyboard.", chips: ["DOCX", "PDF", "HTML", "RTF"] },
          { href: "/sheets", icon: <Table2 size={18} />, title: "Spreadsheets", desc: "Formulas (SUM, IF, VLOOKUP…), multiple sheets, merge, freeze, sorting, conditional formatting, charts, and school/finance templates.", chips: ["XLSX", "CSV", "Charts", "PDF"] },
          { href: "/wordpress", icon: <Globe size={18} />, title: "WordPress", desc: "Connect real sites via secure Application Passwords. Draft, schedule & publish posts and pages, manage media, categories and comments.", chips: ["REST API", "Secure", "Media"] },
        ].map((m) => (
          <Link key={m.href} href={m.href} className="card group p-5 transition-all hover:border-brand hover:shadow-pop">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}>{m.icon}</div>
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold">{m.title}</h3>
              <ArrowRight size={15} className="text-ink3 transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink2">{m.desc}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {m.chips.map((c) => <span key={c} className="chip !text-[10.5px]">{c}</span>)}
            </div>
          </Link>
        ))}
      </div>

      {/* templates strip */}
      <div className="card mt-5 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-[14px] font-bold"><Sparkles size={15} className="text-gold" /> Templates</h2>
          <button className="btn btn-ghost !py-1.5 text-[12px]" onClick={() => router.push("/templates")}>All templates <ChevronRight size={13} /></button>
        </div>
        <div className="flex flex-wrap gap-2">
          {SHEET_TEMPLATES.slice(0, 4).map((t) => (
            <button key={t.id} className="chip chip-brand hover:opacity-80" onClick={async () => {
              if (!user) return;
              const wb = t.build();
              const rec = await createFile(user.id, "sheet", t.name, wb);
              router.push(`/sheets/${rec.id}`);
            }}><Table2 size={12} /> {t.name}</button>
          ))}
          <button className="chip hover:opacity-80" onClick={() => router.push("/templates")}><Languages size={12} /> اردو templates</button>
          <button className="chip hover:opacity-80" onClick={() => router.push("/templates")}><LayoutTemplate size={12} /> Letterhead</button>
        </div>
      </div>
    </div>
  );
}
