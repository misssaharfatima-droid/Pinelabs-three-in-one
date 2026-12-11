"use client";
import React, { useEffect, useState, useRef } from "react";
import {
  User, Moon, Sun, Database, Download, Upload, AlertTriangle, Info, Loader2, KeyRound, Globe,
  Monitor, Palette,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import { useToast } from "@/lib/toast";
import { storageStats, exportAllData, importAllData } from "@/lib/store";
import { formatBytes, download } from "@/lib/utils";
import { Modal, EmptyState } from "@/components/ui/bits";

export default function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const { push } = useToast();
  const [stats, setStats] = useState<Awaited<ReturnType<typeof storageStats>> | null>(null);
  const [quota, setQuota] = useState<{ used: number; total: number } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    storageStats(user.id).then(setStats);
    navigator.storage?.estimate?.().then((e) => setQuota({ used: e.usage ?? 0, total: e.quota ?? 0 }));
  }, [user]);

  if (!user) {
    return <div className="mx-auto max-w-lg px-6 py-14"><EmptyState icon={<User size={26} />} title="Sign in to manage settings" action={<button className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent("pinelabs:signin"))}>Sign in</button>} /></div>;
  }

  return (
    <div className="mx-auto max-w-[760px] px-6 py-6">
      <h2 className="mb-1 text-[17px] font-bold">Settings</h2>
      <p className="mb-5 text-[13px] text-ink3">Account, appearance and data — all stored locally on this device.</p>

      {/* account */}
      <section className="card mb-4 p-5">
        <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold"><User size={15} className="text-brand" /> Account</h3>
        <div className="grid grid-cols-[110px_1fr] gap-y-2 text-[13px]">
          <span className="text-ink3">Name</span><span className="font-medium">{user.name}</span>
          <span className="text-ink3">Email</span><span className="font-medium">{user.email}</span>
          <span className="text-ink3">Mode</span><span>{user.guest ? "Guest (this device only)" : "Registered account"}</span>
        </div>
        {user.guest && (
          <div className="mt-3 rounded-lg px-3 py-2 text-[12px]" style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>
            You are browsing as a guest. Create an account to keep files under your own workspace.
          </div>
        )}
        <div className="mt-3 rounded-lg border px-3 py-2.5 text-[12px] leading-relaxed text-ink2" style={{ borderColor: "var(--border)" }}>
          <strong className="flex items-center gap-1.5"><KeyRound size={12} /> How authentication works</strong>
          Accounts are stored in this browser&apos;s encrypted IndexedDB. Passwords are salted and hashed with PBKDF2-SHA256 (120,000 iterations) and never leave the device. WordPress Application Passwords (stored separately, AES-GCM encrypted) are also device-only.
        </div>
      </section>

      {/* appearance */}
      <section className="card mb-4 p-5">
        <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold"><Palette size={15} className="text-brand" /> Appearance</h3>
        <div className="grid grid-cols-2 gap-2">
          {(["light", "dark"] as const).map((t) => (
            <button key={t} className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-[13px] font-medium transition-all ${theme === t ? "border-brand bg-brandsoft text-brand" : "border-line hover:bg-surface2"}`} onClick={() => setTheme(t)}>
              {t === "light" ? <Sun size={16} /> : <Moon size={16} />} {t === "light" ? "Light" : "Dark"} mode
            </button>
          ))}
        </div>
      </section>

      {/* storage */}
      <section className="card mb-4 p-5">
        <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold"><Database size={15} className="text-brand" /> Storage</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ["Documents", stats?.docs ?? 0], ["Spreadsheets", stats?.sheets ?? 0], ["In trash", stats?.trash ?? 0], ["Data size", formatBytes(stats?.bytes ?? 0)],
          ].map(([l, v]) => (
            <div key={String(l)} className="rounded-xl p-3" style={{ background: "var(--surface-2)" }}>
              <div className="stat-num text-[17px] font-bold">{v}</div>
              <div className="text-[11px] text-ink3">{l}</div>
            </div>
          ))}
        </div>
        {quota && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-[11.5px] text-ink3">
              <span>Browser storage: {formatBytes(quota.used)} used</span>
              <span>of {formatBytes(quota.total)} available</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full" style={{ background: "var(--surface-3)" }}>
              <div className="h-full rounded-full" style={{ width: `${Math.max(1.5, (quota.used / Math.max(1, quota.total)) * 100)}%`, background: "var(--brand)" }} />
            </div>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-outline" onClick={async () => {
            const blob = await exportAllData(user.id);
            download(blob, `pinelabs-backup-${new Date().toISOString().slice(0, 10)}.json`);
            push("success", "Backup downloaded");
          }}><Download size={14} /> Export all data (JSON)</button>
          <button className="btn btn-outline" onClick={() => fileRef.current?.click()}><Upload size={14} /> Import backup</button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              const n = await importAllData(user.id, await f.text());
              push("success", `Imported ${n} files`);
              storageStats(user.id).then(setStats);
            } catch (err) {
              push("error", "Import failed", err instanceof Error ? err.message : undefined);
            }
            e.target.value = "";
          }} />
        </div>
      </section>

      {/* danger */}
      <section className="card border-danger p-5" style={{ borderColor: "color-mix(in srgb, var(--danger) 30%, transparent)" }}>
        <h3 className="mb-2 flex items-center gap-2 text-[14px] font-bold text-danger"><AlertTriangle size={15} /> Danger zone</h3>
        <p className="mb-3 text-[12.5px] text-ink2">Clearing data permanently removes every document, spreadsheet, folder and WordPress connection stored on this device.</p>
        <button className="btn btn-danger" onClick={() => setConfirmReset(true)}>Clear all local data</button>
      </section>

      {/* about */}
      <section className="card mt-4 p-5">
        <h3 className="mb-3 flex items-center gap-2 text-[14px] font-bold"><Info size={15} className="text-brand" /> About Pinelabs</h3>
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/pinehills-logo.png" alt="Pine Hills" className="h-12 w-12 rounded-xl bg-white object-contain p-1 shadow-card" />
          <div>
            <div className="text-[14px] font-extrabold text-brand">PINELABS — Three-in-One Office Suite</div>
            <div className="text-[12px] text-ink3">Version 1.0 • A Pine Hills INAHS Abbottabad productivity project</div>
          </div>
        </div>
        <div className="mt-3 space-y-1.5 text-[12px] leading-relaxed text-ink2">
          <p><strong>Built with:</strong> Next.js, React, Tailwind CSS, HyperFormula, ExcelJS, docx, jsPDF, html2canvas-pro, Dexie, Recharts.</p>
          <p><strong>Urdu fonts:</strong> Jameel Noori Nastaleeq, Mehr Nastaliq Web (bundled), Noto Nastaliq Urdu / Noto Naskh Arabic / Noto Sans Arabic (OFL — Google).</p>
          <p><strong>Inspired by open-source:</strong> MS-Word-Clone, bayaaz, WebUrdu, HarfSaz, qalam-urdu-ocr, inpage, SheetJS, Univer — thanks to their authors.</p>
          <p>See the full license &amp; attribution list in the <a className="font-semibold text-brand underline" href="/help#licenses">Help → Licenses</a> section.</p>
        </div>
      </section>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Clear all local data?" footer={
        <>
          <button className="btn btn-ghost" onClick={() => setConfirmReset(false)}>Cancel</button>
          <button className="btn btn-danger" onClick={async () => {
            const { default: dbx } = await import("@/lib/db");
            await dbx.delete();
            setConfirmReset(false);
            localStorage.removeItem("pinelabs.session");
            window.location.href = "/";
          }}>Yes, delete everything</button>
        </>
      }>
        <p className="text-[13px] text-ink2">This deletes all accounts, files, versions and WordPress connections stored in this browser. Export a backup first if you need one.</p>
      </Modal>
    </div>
  );
}
