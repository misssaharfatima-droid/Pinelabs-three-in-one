"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { TreePine, Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";

export function AuthModal() {
  const { register, login, continueAsGuest } = useAuth();
  const { push } = useToast();
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "register") await register(name, email, pass);
      else await login(email, pass);
      push("success", mode === "register" ? "Workspace created" : "Welcome back");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 no-print" style={{ background: "linear-gradient(140deg, rgba(6,30,20,0.82), rgba(8,52,36,0.82))", backdropFilter: "blur(6px)" }}>
      <div className="anim-pop menu-pop w-full max-w-[400px] overflow-hidden">
        <div className="grad-brand flex flex-col items-center gap-2 px-6 pb-6 pt-7 text-center text-white">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/pinehills-logo.png" alt="Pine Hills" className="h-11 w-11 rounded-lg bg-white/95 object-contain p-0.5" />
            <div className="text-left">
              <div className="text-[19px] font-extrabold tracking-wide">PINELABS</div>
              <div className="text-[11px] text-white/75">Three-in-One Office Suite</div>
            </div>
          </div>
          <p className="mt-1 text-[12px] leading-relaxed text-white/80">
            Word processor with Urdu Nastaliq • Spreadsheets • WordPress.<br />Accounts are stored safely on this device.
          </p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-3 px-6 py-5">
          <div className="mb-1 grid grid-cols-2 gap-1 rounded-lg p-1" style={{ background: "var(--surface-3)" }}>
            <button type="button" className={`rounded-md py-1.5 text-[13px] font-semibold transition ${mode === "login" ? "bg-surface text-ink shadow-sm" : "text-ink3"}`} onClick={() => setMode("login")}>Sign in</button>
            <button type="button" className={`rounded-md py-1.5 text-[13px] font-semibold transition ${mode === "register" ? "bg-surface text-ink shadow-sm" : "text-ink3"}`} onClick={() => setMode("register")}>Create account</button>
          </div>
          {mode === "register" && (
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold text-ink2">Full name</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sahar Fatima" required />
            </label>
          )}
          <label className="block">
            <span className="mb-1 block text-[12px] font-semibold text-ink2">Email</span>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-semibold text-ink2">Password</span>
            <div className="relative">
              <input className="input pr-9" type={showPass ? "text" : "password"} value={pass} onChange={(e) => setPass(e.target.value)} placeholder="At least 6 characters" required minLength={6} />
              <button type="button" className="icon-btn absolute right-1 top-1/2 -translate-y-1/2" onClick={() => setShowPass((s) => !s)} aria-label="Toggle password visibility">
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>
          {error && <div className="rounded-lg px-3 py-2 text-[12px] font-medium" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>{error}</div>}
          <button className="btn btn-primary w-full" disabled={busy}>
            {busy && <Loader2 size={15} className="spin" />}
            {mode === "register" ? "Create workspace" : "Sign in"}
          </button>
          <button type="button" className="btn btn-ghost w-full" onClick={continueAsGuest}>
            <TreePine size={15} /> Continue as guest
          </button>
          <p className="text-center text-[11px] leading-relaxed text-ink3">
            Passwords are salted &amp; hashed (PBKDF2, 120k iterations) on this device.<br />Nothing is sent to any server.
          </p>
        </form>
      </div>
    </div>
  );
}
