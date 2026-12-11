"use client";
/* App shell: sidebar navigation + topbar. Wrap every page. */
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, FileText, Sheet, Globe, LayoutTemplate, Trash2, LifeBuoy, Settings as SettingsIcon,
  Search, Moon, Sun, Menu, X, ChevronLeft, HardDrive, LogOut, Plus, Loader2,
} from "lucide-react";
import { useTheme } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
import { cx, formatBytes, initials } from "@/lib/utils";
import { Dropdown } from "@/components/ui/bits";
import { CommandPalette } from "./CommandPalette";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, key: "/" },
  { href: "/docs", label: "Documents", icon: FileText, key: "/docs" },
  { href: "/sheets", label: "Spreadsheets", icon: Sheet, key: "/sheets" },
  { href: "/wordpress", label: "WordPress", icon: Globe, key: "/wordpress" },
  { href: "/templates", label: "Templates", icon: LayoutTemplate, key: "/templates" },
  { href: "/trash", label: "Trash", icon: Trash2, key: "/trash" },
  { href: "/help", label: "Help & Support", icon: LifeBuoy, key: "/help" },
  { href: "/settings", label: "Settings", icon: SettingsIcon, key: "/settings" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggle } = useTheme();
  const { user, ready, showModal, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => {});
  }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const current = NAV.find((n) => (n.key === "/" ? pathname === "/" : pathname.startsWith(n.key)));
  const title = current?.label ?? "Pinelabs";
  const activeKey = current?.key;

  const createNew = useCallback(async (kind: "doc" | "sheet") => {
    if (!user) return;
    const { createFile, blankWorkbook, blankDoc } = await import("@/lib/store");
    const { blankTemplate } = await import("@/lib/doc-templates");
    const rec = await createFile(user.id, kind, kind === "doc" ? "Untitled document" : "Untitled spreadsheet", kind === "doc" ? blankTemplate() : blankWorkbook());
    window.location.href = kind === "doc" ? `/docs/${rec.id}` : `/sheets/${rec.id}`;
  }, [user]);

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="spin text-brand" size={26} />
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-bg">
      {/* Sidebar */}
      <aside
        className={cx(
          "fixed inset-y-0 left-0 z-[150] flex flex-col border-r bg-surface transition-all duration-200 lg:relative",
          collapsed ? "w-[68px]" : "w-[236px]",
          mobileOpen ? "translate-x-0 shadow-float" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className={cx("flex items-center gap-2.5 px-4 pb-2 pt-4", collapsed && "justify-center px-2")}>
          <Link href="/" className="flex items-center gap-2.5 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/pinehills-logo.png" alt="Pine Hills logo" className="h-9 w-9 shrink-0 rounded-lg object-contain" style={{ background: "#fff", padding: 1, boxShadow: "var(--shadow-sm)" }} />
            {!collapsed && (
              <span className="flex flex-col leading-none">
                <span className="text-[16px] font-extrabold tracking-wide text-brand">PINELABS</span>
                <span className="mt-0.5 text-[10px] font-medium text-ink3">Three-in-One Suite</span>
              </span>
            )}
          </Link>
          {!collapsed && <button className="icon-btn ml-auto hidden lg:inline-flex" onClick={() => setCollapsed(true)} aria-label="Collapse sidebar"><ChevronLeft size={16} /></button>}
        </div>
        {collapsed && <button className="icon-btn mx-auto my-1 hidden lg:inline-flex" onClick={() => setCollapsed(false)} aria-label="Expand sidebar"><Menu size={16} /></button>}

        <div className={cx("px-3 pb-2 pt-1", collapsed && "px-2")}>
          {!collapsed ? (
            <button className="btn btn-primary w-full" onClick={() => { createNew("doc"); }} title="New document">
              <Plus size={15} /> New Document
            </button>
          ) : (
            <button className="icon-btn mx-auto flex" onClick={() => { createNew("doc"); }} title="New document"><Plus size={17} /></button>
          )}
        </div>

        <nav className="mt-1 flex-1 space-y-0.5 overflow-y-auto px-2 py-2">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = activeKey === item.key || (item.key !== "/" && pathname.startsWith(item.key));
            const Item = (
              <Link
                key={item.key}
                href={item.href}
                className={cx(
                  "group flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
                  collapsed && "justify-center px-0",
                  active ? "bg-brandsoft text-brand" : "text-ink2 hover:bg-surface3 hover:text-ink",
                )}
                title={collapsed ? item.label : undefined}
              >
                <Icon size={17} className={active ? "text-brand" : "text-ink3 group-hover:text-ink"} />
                {!collapsed && item.label}
              </Link>
            );
            return Item;
          })}
        </nav>

        <div className={cx("space-y-2 border-t px-3 py-3", collapsed && "px-2")}>
          {!collapsed && usage && (
            <div>
              <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-medium text-ink3">
                <HardDrive size={11} /> {formatBytes(usage.used)} used {usage.quota ? `of ${formatBytes(usage.quota)}` : ""}
              </div>
              <div className="h-1 overflow-hidden rounded-full" style={{ background: "var(--surface-3)" }}>
                <div className="h-full rounded-full" style={{ width: `${usage.quota ? Math.max(2, (usage.used / usage.quota) * 100) : 3}%`, background: "var(--brand)" }} />
              </div>
            </div>
          )}
          {user ? (
            <Dropdown
              align="left"
              width={210}
              button={() => (
                <div className={cx("flex cursor-pointer items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-surface3", collapsed && "justify-center")}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white" style={{ background: "var(--brand)" }}>
                    {initials(user.name)}
                  </span>
                  {!collapsed && (
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[12.5px] font-semibold">{user.name}</span>
                      <span className="block truncate text-[10.5px] text-ink3">{user.email}</span>
                    </span>
                  )}
                </div>
              )}
            >
              {(close) => (
                <>
                  <div className="px-3 py-1.5 text-[11px] text-ink3">{user.email}</div>
                  <div className="menu-sep" />
                  <button className="menu-item" onClick={() => { close(); window.location.href = "/settings"; }}><SettingsIcon size={14} /> Settings</button>
                  <button className="menu-item danger" onClick={() => { logout(); close(); }}><LogOut size={14} /> Sign out</button>
                </>
              )}
            </Dropdown>
          ) : (
            <button className="btn btn-outline w-full" onClick={() => window.dispatchEvent(new CustomEvent("pinelabs:signin"))}>Sign in</button>
          )}
        </div>
      </aside>

      {mobileOpen && <div className="fixed inset-0 z-[140] bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)} />}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-[52px] shrink-0 items-center gap-3 border-b bg-surface px-4">
          <button className="icon-btn lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
          <h1 className="truncate text-[15px] font-semibold">{title}</h1>
          <div className="ml-auto flex items-center gap-1.5">
            <button className="btn btn-ghost hidden gap-1.5 sm:flex" onClick={() => setPaletteOpen(true)}>
              <Search size={14} /> Search <span className="kbd ml-1">Ctrl K</span>
            </button>
            <button className="icon-btn sm:hidden" onClick={() => setPaletteOpen(true)} aria-label="Search"><Search size={16} /></button>
            <button className="icon-btn" onClick={toggle} aria-label="Toggle theme">
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
      </div>

      {showModal && null}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}

export function MobileXButton() {
  return <X size={16} />;
}
