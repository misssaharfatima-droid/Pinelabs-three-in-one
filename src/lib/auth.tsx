"use client";
/* Local-first authentication: accounts live in the user's own browser
   (IndexedDB). Passwords are salted + hashed with PBKDF2-SHA256 via WebCrypto.
   A guest workspace is available without an account. */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import db, { uid } from "./db";
import type { SessionUser } from "./types";
import { AuthModal } from "@/components/shell/AuthModal";

const SESSION_KEY = "pinelabs.session";
const GUEST: SessionUser = { id: "guest", name: "Guest", email: "This device", guest: true };

async function derive(pass: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 120_000 }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface AuthCtx {
  user: SessionUser | null;
  ready: boolean;
  showModal: boolean;
  requireAuth: () => void;
  register: (name: string, email: string, pass: string) => Promise<void>;
  login: (email: string, pass: string) => Promise<void>;
  logout: () => void;
  continueAsGuest: () => void;
}
const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) setUser(JSON.parse(raw));
    } catch { /* ignore */ }
    setReady(true);
    const open = () => setShowModal(true);
    window.addEventListener("pinelabs:signin", open);
    return () => window.removeEventListener("pinelabs:signin", open);
  }, []);

  const persist = (u: SessionUser | null) => {
    setUser(u);
    if (u) localStorage.setItem(SESSION_KEY, JSON.stringify(u));
    else localStorage.removeItem(SESSION_KEY);
  };

  const register = useCallback(async (name: string, email: string, pass: string) => {
    const mail = email.trim().toLowerCase();
    if (!mail.includes("@")) throw new Error("Please enter a valid email address.");
    if (pass.length < 6) throw new Error("Password must be at least 6 characters.");
    const existing = await db.accounts.where("email").equals(mail).first();
    if (existing) throw new Error("An account with this email already exists on this device.");
    const salt = uid();
    const passHash = await derive(pass, salt);
    const acc = { id: uid(), name: name.trim() || "My Workspace", email: mail, passHash, salt, createdAt: Date.now() };
    await db.accounts.add(acc);
    persist({ id: acc.id, name: acc.name, email: acc.email });
    setShowModal(false);
  }, []);

  const login = useCallback(async (email: string, pass: string) => {
    const mail = email.trim().toLowerCase();
    const acc = await db.accounts.where("email").equals(mail).first();
    if (!acc) throw new Error("No account found with this email on this device.");
    const hash = await derive(pass, acc.salt);
    if (hash !== acc.passHash) throw new Error("Incorrect password.");
    persist({ id: acc.id, name: acc.name, email: acc.email });
    setShowModal(false);
  }, []);

  const logout = useCallback(() => persist(null), []);
  const continueAsGuest = useCallback(() => { persist(GUEST); setShowModal(false); }, []);
  const requireAuth = useCallback(() => setShowModal(true), []);

  const value = useMemo(
    () => ({ user, ready, showModal, requireAuth, register, login, logout, continueAsGuest }),
    [user, ready, showModal, register, login, logout, continueAsGuest],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {showModal && <AuthModal />}
    </Ctx.Provider>
  );
}
