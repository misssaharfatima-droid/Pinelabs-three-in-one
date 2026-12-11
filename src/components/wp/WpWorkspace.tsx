"use client";
/* PINELABS WordPress workspace: connect sites, manage posts/pages/media/comments */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Globe, Plus, RefreshCw, Trash2, Pencil, ExternalLink, Upload, Search, X, Check,
  FileText, FileStack, Image as ImageIcon, MessageSquare, ShieldAlert, Loader2,
  Calendar, Tag as TagIcon, FolderOpen, Save, Eye, Lock, Download, ChevronDown, LogOut, FileDown,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { listSites, saveSite, removeSite, discoverSite, testSite, wpApi, decSecret, type WpPost } from "@/lib/wp";
import { useToast } from "@/lib/toast";
import { Modal, Dropdown, EmptyState, Spinner, Tip } from "@/components/ui/bits";
import { cx, formatBytes, imageFileToDataUrl } from "@/lib/utils";
import { downloadDocx } from "@/lib/docx-export";
import type { WpSite } from "@/lib/types";

type Tab = "posts" | "pages" | "media" | "comments" | "info";
interface MediaItem { id: number; source_url: string; title: { rendered: string }; media_details?: { width?: number; height?: number; filesize?: number; sizes?: Record<string, { source_url: string; width: number; height: number }> }; alt_text?: string; mime_type?: string }
interface Category { id: number; name: string; count?: number }
interface TagItem { id: number; name: string }
interface Comment { id: number; post: number; author_name: string; content: { rendered: string }; date: string; status: string; link?: string }

const STATUS_BADGE: Record<string, string> = {
  publish: "#E3F3EB|#0A5C40", draft: "#EEF3EF|#4c5a51", pending: "#FEF0C7|#93370D",
  future: "#E8F1FB|#1570EF", private: "#F4EBFE|#6941C6", trash: "#FEE4E2|#B42318",
};

function StatusBadge({ status }: { status: string }) {
  const [bg, color] = (STATUS_BADGE[status] ?? "#EEF3EF|#4c5a51").split("|");
  return <span className="rounded-full px-2 py-0.5 text-[10.5px] font-bold" style={{ background: bg, color }}>{status}</span>;
}

export default function WpWorkspace() {
  const { user } = useAuth();
  const { push } = useToast();
  const [sites, setSites] = useState<WpSite[]>([]);
  const [active, setActive] = useState<WpSite | null>(null);
  const [tab, setTab] = useState<Tab>("posts");
  const [connectOpen, setConnectOpen] = useState(false);

  const refreshSites = useCallback(async () => {
    if (!user) return;
    const rows = await listSites(user.id);
    setSites(rows);
    setActive((cur) => (cur ? rows.find((r) => r.id === cur.id) ?? rows[0] ?? null : rows[0] ?? null));
  }, [user]);

  useEffect(() => { refreshSites(); }, [refreshSites]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-6 py-14">
        <EmptyState icon={<Globe size={26} />} title="Sign in to manage WordPress sites" desc="Connections are stored encrypted on this device, per account." action={<button className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent("pinelabs:signin"))}>Sign in</button>} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1150px] px-6 py-6">
      {/* sites bar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {sites.map((s) => (
          <button key={s.id} className={cx("flex items-center gap-2 rounded-xl border px-3.5 py-2 text-[13px] font-medium transition-all", active?.id === s.id ? "border-brand bg-brandsoft text-brand" : "border-line bg-surface text-ink2 hover:border-brand")} onClick={() => setActive(s)}>
            <Globe size={14} />
            <span className="max-w-[180px] truncate">{s.name}</span>
          </button>
        ))}
        <button className="btn btn-outline !py-2" onClick={() => setConnectOpen(true)}><Plus size={14} /> Connect site</button>
        {active && (
          <Dropdown align="right" width={200} button={() => <button className="icon-btn" title="Site options"><ChevronDown size={14} /></button>}>
            {(close) => (
              <>
                <button className="menu-item" onClick={() => { window.open(active.url, "_blank"); close(); }}><ExternalLink size={14} /> Open site</button>
                <button className="menu-item" onClick={async () => { close(); const res = await testSite(active); if (res.ok) push("success", "Connection OK", `Signed in as ${res.name}`); else push("error", "Connection failed", res.error); }}><ShieldAlert size={14} /> Test connection</button>
                <button className="menu-item danger" onClick={async () => { close(); if (confirm(`Disconnect “${active.name}”? The stored app password will be deleted from this device.`)) { await removeSite(active.id); refreshSites(); push("info", "Site disconnected"); } }}><LogOut size={14} /> Disconnect</button>
              </>
            )}
          </Dropdown>
        )}
      </div>

      {!sites.length ? (
        <ConnectWizard onConnected={() => { setConnectOpen(false); refreshSites(); }} standalone />
      ) : active ? (
        <>
          <SiteWorkspace site={active} tab={tab} setTab={setTab} />
        </>
      ) : null}

      <Modal open={connectOpen} onClose={() => setConnectOpen(false)} title="Connect a WordPress site" wide>
        <ConnectWizard onConnected={() => { setConnectOpen(false); refreshSites(); }} />
      </Modal>
    </div>
  );
}

/* ── connect wizard ── */
function ConnectWizard({ onConnected, standalone }: { onConnected: () => void; standalone?: boolean }) {
  const { user } = useAuth();
  const { push } = useToast();
  const [step, setStep] = useState(1);
  const [url, setUrl] = useState("");
  const [siteName, setSiteName] = useState("");
  const [siteUrl, setSiteUrl] = useState("");
  const [checking, setChecking] = useState(false);
  const [username, setUsername] = useState("");
  const [appPass, setAppPass] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const discover = async () => {
    setChecking(true);
    setError("");
    try {
      const res = await discoverSite(url);
      if (!res.ok) { setError(res.error ?? "Could not reach the site."); return; }
      setSiteName(res.name ?? "");
      setSiteUrl(res.url ?? "");
      setStep(2);
    } finally {
      setChecking(false);
    }
  };

  const connect = async () => {
    if (!user) return;
    setSaving(true);
    setError("");
    try {
      const site = await saveSite(user.id, siteUrl, username, appPass, siteName || siteUrl);
      const test = await testSite(site);
      if (!test.ok) {
        await removeSite(site.id);
        setError(test.error ?? "Authentication failed. Check your username and Application Password.");
        return;
      }
      push("success", "Connected!", `${site.name} — signed in as ${test.name}`);
      onConnected();
    } finally {
      setSaving(false);
    }
  };

  const inner = (
    <div className="space-y-4">
      {step === 1 ? (
        <>
          <label className="block">
            <span className="mb-1 block text-[12px] font-semibold">Website address</span>
            <input className="input" placeholder="https://your-wordpress-site.com" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && discover()} autoFocus />
          </label>
          {error && <div className="rounded-lg px-3 py-2 text-[12.5px]" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>{error}</div>}
          <button className="btn btn-primary w-full" disabled={checking || !url.trim()} onClick={discover}>
            {checking ? <Spinner size={14} /> : <Search size={14} />} Check site
          </button>
          <p className="text-[11.5px] leading-relaxed text-ink3">Pinelabs verifies the WordPress REST API (/wp-json) is reachable. Both http and https sites work.</p>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 rounded-lg px-3 py-2 text-[12.5px]" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}>
            <Check size={14} /> <span className="font-semibold">{siteName}</span> <span className="text-ink3">({siteUrl})</span>
            <button className="ml-auto text-[11px] underline" onClick={() => setStep(1)}>change</button>
          </div>
          <div className="rounded-lg border p-3 text-[12px] leading-relaxed text-ink2" style={{ borderColor: "var(--border)" }}>
            <strong className="flex items-center gap-1.5"><Lock size={12} /> Create an Application Password</strong>
            In your WordPress admin: <b>Users → Your Profile → Application Passwords</b> (or open <code className="rounded bg-surface3 px-1">{siteUrl}/wp-admin/profile.php</code>). Add a new password named “Pinelabs” and paste it below. Never share your real admin password.
          </div>
          <label className="block">
            <span className="mb-1 block text-[12px] font-semibold">Username</span>
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="your wp username" autoFocus />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12px] font-semibold">Application password</span>
            <input className="input font-mono" type="password" value={appPass} onChange={(e) => setAppPass(e.target.value)} placeholder="xxxx xxxx xxxx xxxx xxxx xxxx" />
          </label>
          {error && <div className="rounded-lg px-3 py-2 text-[12.5px]" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>{error}</div>}
          <button className="btn btn-primary w-full" disabled={saving || !username.trim() || !appPass.trim()} onClick={connect}>
            {saving ? <Spinner size={14} /> : <ShieldAlert size={14} />} Connect securely
          </button>
          <p className="text-[11px] leading-relaxed text-ink3">
            The password is AES-GCM encrypted and stored only in this browser. Requests are relayed per-request through the Pinelabs proxy — nothing is ever stored on our servers.
          </p>
        </>
      )}
    </div>
  );

  if (standalone) {
    return (
      <div className="mx-auto max-w-[560px]">
        <div className="card p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: "var(--brand-soft)", color: "var(--brand)" }}><Globe size={22} /></span>
            <div>
              <h2 className="text-[16px] font-bold">Connect your first WordPress site</h2>
              <p className="text-[12.5px] text-ink3">Manage posts, pages, media and comments from Pinelabs.</p>
            </div>
          </div>
          {inner}
        </div>
        <div className="card mt-4 p-4 text-[12.5px] leading-relaxed text-ink2">
          <div className="mb-1.5 flex items-center gap-1.5 font-bold"><ShieldAlert size={14} className="text-warn" /> Honest capability list</div>
          <p>Works: posts &amp; pages (draft/schedule/publish), categories, tags, media upload, featured images, comment moderation, SEO preview (with Yoast SEO installed).</p>
          <p className="mt-1.5">Not possible via REST (and therefore not shown as fake buttons): installing themes/plugins, user management, core site settings.</p>
        </div>
      </div>
    );
  }
  return inner;
}

/* ── workspace for a connected site ── */
function SiteWorkspace({ site, tab, setTab }: { site: WpSite; tab: Tab; setTab: (t: Tab) => void }) {
  const TABS: Array<[Tab, string, React.ReactNode]> = [
    ["posts", "Posts", <FileText size={14} key="p" />],
    ["pages", "Pages", <FileStack size={14} key="g" />],
    ["media", "Media", <ImageIcon size={14} key="m" />],
    ["comments", "Comments", <MessageSquare size={14} key="c" />],
    ["info", "Site & limits", <ShieldAlert size={14} key="i" />],
  ];
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-1 border-b px-3 py-1.5">
        {TABS.map(([id, label, icon]) => (
          <button key={id} className={cx("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors", tab === id ? "bg-brandsoft text-brand" : "text-ink2 hover:bg-surface3")} onClick={() => setTab(id)}>
            {icon} {label}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-2 text-[11.5px] text-ink3"><Globe size={12} /> {site.url.replace(/^https?:\/\//, "")}</span>
      </div>
      <div className="p-4">
        {tab === "posts" && <PostsPanel site={site} type="posts" />}
        {tab === "pages" && <PostsPanel site={site} type="pages" />}
        {tab === "media" && <MediaPanel site={site} />}
        {tab === "comments" && <CommentsPanel site={site} />}
        {tab === "info" && <SiteInfoPanel site={site} />}
      </div>
    </div>
  );
}

/* ── posts & pages panel ── */
function PostsPanel({ site, type }: { site: WpSite; type: "posts" | "pages" }) {
  const { push } = useToast();
  const [posts, setPosts] = useState<WpPost[] | null>(null);
  const [status, setStatus] = useState("any");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<{ post: WpPost | null } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const res = await wpApi.listPosts(site, { type, status, search, page });
      if (res.ok) setPosts(res.data as WpPost[]);
      else { setPosts([]); push("error", "Could not load", res.error ?? "Request failed"); }
    } finally {
      setBusy(false);
    }
  }, [site, type, status, search, page, push]);

  useEffect(() => { load(); }, [load]);

  if (editor) {
    return <PostEditor site={site} type={type} post={editor.post} onClose={() => { setEditor(null); load(); }} />;
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="text-[14px] font-bold">{type === "posts" ? "Posts" : "Pages"}</h3>
        <select className="input !w-auto !py-1.5" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          {[["any", "All statuses"], ["publish", "Published"], ["draft", "Drafts"], ["pending", "Pending review"], ["future", "Scheduled"], ["private", "Private"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink3" />
          <input className="input !w-[200px] !py-1.5 pl-7" placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
        <button className="icon-btn" onClick={load} title="Refresh"><RefreshCw size={14} className={busy ? "spin" : ""} /></button>
        <button className="btn btn-primary ml-auto !py-1.5" onClick={() => setEditor({ post: null })}><Plus size={14} /> New {type === "posts" ? "post" : "page"}</button>
      </div>

      {posts === null ? (
        <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-12" />)}</div>
      ) : posts.length === 0 ? (
        <EmptyState icon={<FileText size={24} />} title="Nothing here yet" desc="Create your first item — it can be saved as a draft, scheduled, or published directly." action={<button className="btn btn-primary" onClick={() => setEditor({ post: null })}><Plus size={14} /> Create</button>} />
      ) : (
        <div className="overflow-hidden rounded-xl border" style={{ borderColor: "var(--border)" }}>
          {posts.map((p) => (
            <div key={p.id} className="flex items-center gap-3 border-b px-4 py-2.5 last:border-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[13px] font-semibold" dangerouslySetInnerHTML={{ __html: p.title?.rendered ?? "(no title)" }} />
                  <StatusBadge status={p.status} />
                </div>
                <div className="mt-0.5 text-[11px] text-ink3">
                  {p.status === "future" ? `Scheduled ${new Date(p.date).toLocaleString()}` : `Modified ${new Date(p.modified).toLocaleDateString()}`} • by user #{p.author}
                </div>
              </div>
              <button className="icon-btn" title="Edit" onClick={() => setEditor({ post: p })}><Pencil size={14} /></button>
              <button className="icon-btn" title="View on site" onClick={() => window.open(p.link, "_blank")}><ExternalLink size={14} /></button>
              <button className="icon-btn" title="Export as DOCX" onClick={async () => {
                const html = p.content?.rendered ?? "";
                await downloadDocx({ html, settings: { orientation: "portrait", paper: "A4", margins: { top: 25, right: 25, bottom: 25, left: 25 }, headerText: "", footerText: "", showHeader: false, showFooter: true, showPageNumbers: true, headerAlign: "center", footerAlign: "center", defaultDir: "ltr", defaultFont: "'Inter Variable', sans-serif", defaultFontSize: 16, lineSpacing: 1.3 } }, (p.title?.rendered ?? "post").replace(/<[^>]*>/g, "").slice(0, 40));
                push("success", "DOCX downloaded");
              }}><FileDown size={14} /></button>
              <button className="icon-btn" title="Move to trash" onClick={async () => {
                if (!confirm(`Move “${(p.title?.rendered ?? "").replace(/<[^>]*>/g, "")}” to trash?`)) return;
                const res = await wpApi.deletePost(site, p.id, type);
                if (res.ok) { push("info", "Moved to site trash"); load(); } else push("error", "Delete failed", res.error);
              }}><Trash2 size={14} className="text-danger" /></button>
            </div>
          ))}
        </div>
      )}
      {posts && posts.length === 12 && (
        <div className="mt-3 flex justify-center gap-2">
          <button className="btn btn-outline !py-1" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span className="flex items-center text-[12px] text-ink3">Page {page}</span>
          <button className="btn btn-outline !py-1" onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}

/* ── post editor ── */
function PostEditor({ site, type, post, onClose }: { site: WpSite; type: "posts" | "pages"; post: WpPost | null; onClose: () => void }) {
  const { push } = useToast();
  const [title, setTitle] = useState(post ? (post.title?.rendered ?? "").replace(/<[^>]*>/g, "") : "");
  const [content, setContent] = useState(post?.content?.raw ?? post?.content?.rendered ?? "");
  const [excerpt, setExcerpt] = useState(post?.excerpt?.rendered?.replace(/<[^>]*>/g, "") ?? "");
  const [status, setStatus] = useState(post?.status ?? "draft");
  const [scheduleDate, setScheduleDate] = useState(post?.status === "future" ? post.date.slice(0, 16) : "");
  const [slug, setSlug] = useState(post?.slug ?? "");
  const [cats, setCats] = useState<Category[]>([]);
  const [selCats, setSelCats] = useState<number[]>(post?.categories ?? []);
  const [newCat, setNewCat] = useState("");
  const [tags, setTags] = useState<TagItem[]>([]);
  const [selTags, setSelTags] = useState<number[]>(post?.tags ?? []);
  const [newTag, setNewTag] = useState("");
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [featured, setFeatured] = useState<number | null>(post?.featured_media ?? null);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [htmlMode, setHtmlMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyMsg, setBusyMsg] = useState("");
  const contentRef = useRef<HTMLDivElement | null>(null);
  const uploadInput = useRef<HTMLInputElement | null>(null);
  const isPosts = type === "posts";

  const seo = (post?.yoast_head_json ?? null) as Record<string, unknown> | null;

  useEffect(() => {
    if (contentRef.current && !contentRef.current.innerHTML) contentRef.current.innerHTML = content;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (async () => {
      if (!isPosts) return;
      const [c, t, m] = await Promise.all([wpApi.listCategories(site), wpApi.listTags(site), wpApi.listMedia(site, 1)]);
      if (c.ok) setCats(c.data as Category[]);
      if (t.ok) setTags(t.data as TagItem[]);
      if (m.ok) setMedia(m.data as MediaItem[]);
    })();
  }, [site, isPosts]);

  const exec = (cmd: string, v?: string) => {
    contentRef.current?.focus();
    document.execCommand(cmd, false, v);
    setContent(contentRef.current?.innerHTML ?? "");
  };

  const upload = async (file: File) => {
    setBusyMsg(`Uploading ${file.name}…`);
    try {
      const res = await wpApi.uploadMedia(site, file);
      if (!res.ok) { push("error", "Upload failed", res.error ?? "Check permissions"); return null; }
      const item = res.data as MediaItem;
      setMedia((m) => [item, ...m]);
      push("success", "Media uploaded");
      return item;
    } finally {
      setBusyMsg("");
    }
  };

  const save = async (publish?: boolean) => {
    setSaving(true);
    try {
      const finalContent = htmlMode ? content : (contentRef.current?.innerHTML ?? content);
      const payload: Record<string, unknown> = {
        title,
        content: finalContent,
        excerpt,
        slug: slug || undefined,
        status: publish ? "publish" : status === "future" ? "future" : status,
      };
      if (publish) payload.status = "publish";
      if (payload.status === "future") {
        if (!scheduleDate) { push("warn", "Pick a schedule date"); return; }
        payload.date = scheduleDate;
        payload.status = "future";
      }
      if (isPosts) {
        payload.categories = selCats;
        payload.tags = selTags;
      }
      if (featured !== null) payload.featured_media = featured;
      const res = post
        ? await wpApi.updatePost(site, post.id, payload, type)
        : await wpApi.createPost(site, payload, type);
      if (!res.ok) { push("error", "Save failed", res.error ?? "Check your permissions"); return; }
      push("success", post ? "Updated" : payload.status === "publish" ? "Published!" : payload.status === "future" ? "Scheduled!" : "Saved as draft");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <button className="btn btn-ghost !py-1.5" onClick={onClose}><X size={14} /> Back</button>
        <h3 className="text-[14px] font-bold">{post ? "Edit" : "New"} {isPosts ? "post" : "page"} {post && <span className="text-ink3">#{post.id}</span>}</h3>
        <div className="ml-auto flex gap-2">
          <button className="btn btn-outline !py-1.5" disabled={saving} onClick={() => save(false)}><Save size={13} /> {status === "future" ? "Update schedule" : "Save draft"}</button>
          <button className="btn btn-primary !py-1.5" disabled={saving} onClick={() => save(true)}>{saving ? <Spinner size={13} /> : <Eye size={13} />} Publish</button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_300px]">
        {/* main column */}
        <div className="space-y-3">
          <input className="input !text-[17px] !font-semibold" placeholder={isPosts ? "Post title…" : "Page title…"} value={title} onChange={(e) => setTitle(e.target.value)} />

          {/* mini toolbar */}
          <div className="flex flex-wrap items-center gap-1 rounded-t-xl border border-b-0 px-2 py-1" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}>
            <button className="icon-btn !h-7 !w-7" onClick={() => exec("bold")}><b className="text-[13px]">B</b></button>
            <button className="icon-btn !h-7 !w-7" onClick={() => exec("italic")}><i className="text-[13px]">I</i></button>
            <button className="icon-btn !h-7 !w-7" onClick={() => exec("underline")}><u className="text-[13px]">U</u></button>
            <button className="icon-btn !h-7 !w-7" onClick={() => exec("formatBlock", "<h2>")}><span className="text-[11px] font-bold">H2</span></button>
            <button className="icon-btn !h-7 !w-7" onClick={() => exec("formatBlock", "<h3>")}><span className="text-[11px] font-bold">H3</span></button>
            <button className="icon-btn !h-7 !w-7" onClick={() => exec("insertUnorderedList")}><span className="text-[12px]">•—</span></button>
            <button className="icon-btn !h-7 !w-7" onClick={() => { const url = prompt("Link URL:", "https://"); if (url) exec("createLink", url); }}><span className="text-[11px]">🔗</span></button>
            <button className="icon-btn !h-7 !w-7" title="Insert image from media" onClick={() => setMediaOpen(true)}><ImageIcon size={13} /></button>
            <button className="icon-btn !h-7 !w-7" title="Upload & insert image" onClick={() => uploadInput.current?.click()}><Upload size={13} /></button>
            <button className={cx("btn !py-0.5 !px-2 text-[11px] ml-auto", htmlMode ? "btn-soft" : "btn-outline")} onClick={() => {
              if (!htmlMode) { setContent(contentRef.current?.innerHTML ?? content); }
              else { setTimeout(() => { if (contentRef.current) contentRef.current.innerHTML = content; }, 0); }
              setHtmlMode(!htmlMode);
            }}>HTML</button>
          </div>
          {htmlMode ? (
            <textarea className="min-h-[300px] w-full rounded-b-xl border p-3 font-mono text-[12.5px]" style={{ borderColor: "var(--border)", background: "var(--surface)" }} value={content} onChange={(e) => setContent(e.target.value)} />
          ) : (
            <div
              ref={contentRef}
              className="doc-flow min-h-[300px] rounded-b-xl border p-4"
              style={{ borderColor: "var(--border)", background: "var(--surface)", direction: /[\u0600-\u06FF]/.test(title) ? "rtl" : "ltr" }}
              contentEditable
              suppressContentEditableWarning
              onInput={() => setContent(contentRef.current?.innerHTML ?? "")}
            />
          )}
          <input ref={uploadInput} type="file" accept="image/*" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const item = await upload(f);
            if (item) {
              if (!htmlMode && contentRef.current) { contentRef.current.focus(); document.execCommand("insertHTML", false, `<img src="${item.source_url}" alt="${item.title?.rendered ?? ""}" style="max-width:100%">`); setContent(contentRef.current.innerHTML); }
            }
            e.target.value = "";
          }} />

          <label className="block">
            <span className="mb-1 block text-[12px] font-semibold">Excerpt / summary</span>
            <textarea className="input min-h-[60px]" value={excerpt} onChange={(e) => setExcerpt(e.target.value)} />
          </label>
        </div>

        {/* side column */}
        <div className="space-y-3">
          <div className="card p-3">
            <div className="mb-2 text-[12px] font-bold">Status &amp; visibility</div>
            <select className="input !py-1.5" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="draft">Draft</option>
              <option value="publish">Published</option>
              <option value="pending">Pending review</option>
              <option value="private">Private</option>
              <option value="future">Scheduled…</option>
            </select>
            {status === "future" && (
              <input type="datetime-local" className="input mt-2 !py-1.5" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} />
            )}
            <label className="mt-2 block">
              <span className="mb-1 block text-[11.5px] font-semibold text-ink2">Slug (URL)</span>
              <input className="input !py-1.5 font-mono text-[12px]" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="auto-from-title" />
            </label>
          </div>

          {isPosts && (
            <div className="card p-3">
              <div className="mb-2 flex items-center justify-between text-[12px] font-bold"><span className="flex items-center gap-1"><FolderOpen size={12} /> Categories</span></div>
              <div className="max-h-[120px] space-y-1 overflow-y-auto">
                {cats.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-[12.5px]">
                    <input type="checkbox" checked={selCats.includes(c.id)} onChange={(e) => setSelCats((s) => e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id))} />
                    {c.name}
                  </label>
                ))}
                {cats.length === 0 && <div className="text-[11.5px] text-ink3">No categories returned</div>}
              </div>
              <div className="mt-2 flex gap-1.5">
                <input className="input !py-1 text-[12px]" placeholder="New category…" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
                <button className="btn btn-soft !py-1 !px-2 text-[11.5px]" onClick={async () => {
                  if (!newCat.trim()) return;
                  const res = await wpApi.createCategory(site, newCat.trim());
                  if (res.ok) { const c = res.data as Category; setCats((s) => [...s, c]); setSelCats((s) => [...s, c.id]); setNewCat(""); } else push("error", "Could not create", res.error);
                }}>Add</button>
              </div>
            </div>
          )}

          {isPosts && (
            <div className="card p-3">
              <div className="mb-2 flex items-center gap-1 text-[12px] font-bold"><TagIcon size={12} /> Tags</div>
              <div className="mb-2 flex flex-wrap gap-1">
                {selTags.map((id) => {
                  const t = tags.find((x) => x.id === id);
                  return (
                    <span key={id} className="chip !text-[11px]">{t?.name ?? `#${id}`}
                      <button onClick={() => setSelTags((s) => s.filter((x) => x !== id))}><X size={10} /></button>
                    </span>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input className="input !py-1 text-[12px]" placeholder="Add tag…" value={newTag} onChange={(e) => setNewTag(e.target.value)} />
                <button className="btn btn-soft !py-1 !px-2 text-[11.5px]" onClick={async () => {
                  if (!newTag.trim()) return;
                  const res = await wpApi.createTag(site, newTag.trim());
                  if (res.ok) { const t = res.data as TagItem; setTags((s) => [...s, t]); setSelTags((s) => [...s, t.id]); setNewTag(""); } else push("error", "Could not create", res.error);
                }}>Add</button>
              </div>
            </div>
          )}

          <div className="card p-3">
            <div className="mb-2 flex items-center justify-between text-[12px] font-bold">
              Featured image
              <button className="btn btn-ghost !py-0.5 !px-1.5 text-[11px]" onClick={() => setMediaOpen(true)}>Choose</button>
            </div>
            {featured ? (
              (() => {
                const item = media.find((m) => m.id === featured);
                return item ? (
                  <div className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.source_url} alt="" className="w-full rounded-lg object-cover" style={{ maxHeight: 130 }} />
                    <button className="icon-btn absolute right-1 top-1 bg-surface" onClick={() => setFeatured(null)}><X size={12} /></button>
                  </div>
                ) : <div className="text-[12px] text-ink3">Media #{featured} (load media tab to preview)</div>;
              })()
            ) : (
              <div className="rounded-lg border border-dashed px-3 py-4 text-center text-[12px] text-ink3" style={{ borderColor: "var(--border-strong)" }}>No featured image</div>
            )}
          </div>

          {/* SEO */}
          <div className="card p-3">
            <div className="mb-2 text-[12px] font-bold">SEO preview</div>
            {seo ? (
              <div className="rounded-lg border p-2.5" style={{ borderColor: "var(--border)" }}>
                <div className="text-[11px] text-[#4d5156]">{site.url}</div>
                <div className="text-[13px] font-medium text-[#1a0dab]">{String(seo.title ?? title)}</div>
                <div className="mt-0.5 line-clamp-2 text-[11.5px] text-[#4d5156]">{String(seo.description ?? (excerpt || "No description — add an excerpt."))}</div>
              </div>
            ) : (
              <p className="text-[11.5px] leading-relaxed text-ink3">Install an SEO plugin (e.g. Yoast) that exposes REST data for a rich Google preview. Editing SEO meta from outside requires the plugin to register REST fields — this is a WordPress limitation, shown honestly.</p>
            )}
          </div>
        </div>
      </div>

      {/* media picker modal */}
      <Modal open={mediaOpen} onClose={() => setMediaOpen(false)} title="Media library" wide footer={
        <>
          <button className="btn btn-outline" onClick={() => uploadInput.current?.click()}><Upload size={13} /> Upload</button>
          <button className="btn btn-primary" onClick={() => setMediaOpen(false)}>Done</button>
        </>
      }>
        <MediaGrid site={site} items={media} setItems={setMedia} onPick={(m) => { setFeatured(m.id); setMediaOpen(false); }} pickMode />
        {busyMsg && <div className="mt-2 flex items-center gap-2 text-[12px] text-ink3"><Loader2 size={13} className="spin" /> {busyMsg}</div>}
      </Modal>
    </div>
  );
}

/* ── media panel ── */
function MediaPanel({ site }: { site: WpSite }) {
  const { push } = useToast();
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement | null>(null);
  const [detail, setDetail] = useState<MediaItem | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const res = await wpApi.listMedia(site, 1);
      if (res.ok) setItems(res.data as MediaItem[]);
      else { setItems([]); push("error", "Could not load media", res.error); }
    } finally {
      setBusy(false);
    }
  }, [site, push]);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <h3 className="text-[14px] font-bold">Media</h3>
        <button className="icon-btn" onClick={load}><RefreshCw size={14} className={busy ? "spin" : ""} /></button>
        <button className="btn btn-primary ml-auto !py-1.5" onClick={() => input.current?.click()}><Upload size={14} /> Upload images</button>
        <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          for (const f of files) {
            const res = await wpApi.uploadMedia(site, f);
            if (res.ok) push("success", `Uploaded ${f.name}`);
            else push("error", `Failed: ${f.name}`, res.error);
          }
          e.target.value = "";
          load();
        }} />
      </div>
      {items === null ? (
        <div className="grid grid-cols-4 gap-3">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-28" />)}</div>
      ) : items.length === 0 ? (
        <EmptyState icon={<ImageIcon size={24} />} title="No media yet" desc="Upload images — they land straight in your WordPress media library." action={<button className="btn btn-primary" onClick={() => input.current?.click()}><Upload size={14} /> Upload</button>} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {items.map((m) => (
            <button key={m.id} className="card group overflow-hidden p-0 text-left transition-all hover:border-brand" onClick={() => setDetail(m)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.media_details?.sizes?.medium?.source_url ?? m.source_url} alt={m.alt_text ?? ""} className="h-28 w-full object-cover" loading="lazy" />
              <div className="px-2.5 py-1.5">
                <div className="truncate text-[11.5px] font-medium">{(m.title?.rendered ?? "media").replace(/<[^>]*>/g, "")}</div>
                <div className="text-[10px] text-ink3">{m.media_details?.width}×{m.media_details?.height} • {formatBytes(m.media_details?.filesize ?? 0)}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail ? (detail.title?.rendered ?? "Media").replace(/<[^>]*>/g, "") : ""} wide>
        {detail && (
          <div className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={detail.source_url} alt={detail.alt_text ?? ""} className="max-h-[320px] w-full rounded-xl object-contain" style={{ background: "var(--surface-2)" }} />
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold">Alt text</span>
              <input className="input" defaultValue={detail.alt_text ?? ""} onBlur={async (e) => {
                const res = await wpApi.updateMedia(site, detail.id, { alt_text: e.target.value });
                if (res.ok) push("success", "Alt text saved"); else push("error", "Save failed", res.error);
              }} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[12px] font-semibold">Title</span>
              <input className="input" defaultValue={(detail.title?.rendered ?? "").replace(/<[^>]*>/g, "")} onBlur={async (e) => {
                const res = await wpApi.updateMedia(site, detail.id, { title: e.target.value });
                if (res.ok) push("success", "Title saved"); else push("error", "Save failed", res.error);
              }} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-outline" onClick={() => { navigator.clipboard.writeText(detail.source_url); push("info", "URL copied"); }}><ExternalLink size={13} /> Copy URL</button>
              <button className="btn btn-outline" onClick={() => window.open(detail.source_url, "_blank")}><Download size={13} /> Download</button>
              <button className="btn btn-danger" onClick={async () => {
                if (!confirm("Delete this file from the media library permanently?")) return;
                const res = await wpApi.deleteMedia(site, detail.id);
                if (res.ok) { push("info", "Deleted"); setDetail(null); load(); } else push("error", "Delete failed", res.error);
              }}><Trash2 size={13} /> Delete</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function MediaGrid({ site, items, setItems, onPick, pickMode }: {
  site: WpSite; items: MediaItem[]; setItems: (m: MediaItem[]) => void; onPick?: (m: MediaItem) => void; pickMode?: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {items.map((m) => (
        <button key={m.id} className="group relative overflow-hidden rounded-lg border" style={{ borderColor: "var(--border)" }} onClick={() => onPick?.(m)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.media_details?.sizes?.medium?.source_url ?? m.source_url} alt="" className="h-20 w-full object-cover" loading="lazy" />
          {pickMode && <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-transparent transition-all group-hover:bg-black/30 group-hover:text-white text-[12px] font-bold">Choose</span>}
        </button>
      ))}
    </div>
  );
}

/* ── comments panel ── */
function CommentsPanel({ site }: { site: WpSite }) {
  const { push } = useToast();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [posts, setPosts] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    const res = await wpApi.listComments(site, 1);
    if (res.ok) {
      const list = res.data as Comment[];
      setComments(list);
      const titles: Record<number, string> = {};
      for (const c of list.slice(0, 20)) {
        if (!titles[c.post]) {
          const pr = await wpApi.getPost(site, c.post);
          if (pr.ok) titles[c.post] = ((pr.data as WpPost).title?.rendered ?? "").replace(/<[^>]*>/g, "");
        }
      }
      setPosts(titles);
    } else {
      setComments([]);
      push("error", "Could not load comments", res.error);
    }
  }, [site, push]);

  useEffect(() => { load(); }, [load]);

  const moderate = async (id: number, status: string) => {
    const res = await wpApi.setCommentStatus(site, id, status);
    if (res.ok) { push("success", `Comment ${status === "approved" ? "approved" : status === "hold" ? "unapproved" : status}`); load(); }
    else push("error", "Failed", res.error);
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <h3 className="text-[14px] font-bold">Comments</h3>
        <button className="icon-btn" onClick={load}><RefreshCw size={14} /></button>
        <span className="text-[11.5px] text-ink3">Moderation depends on your account role.</span>
      </div>
      {comments === null ? (
        <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton h-14" />)}</div>
      ) : comments.length === 0 ? (
        <EmptyState icon={<MessageSquare size={24} />} title="No comments yet" />
      ) : (
        <div className="space-y-2">
          {comments.map((c) => (
            <div key={c.id} className="rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold">{c.author_name}</span>
                <StatusBadge status={c.status === "approved" ? "publish" : c.status} />
                <span className="text-[11px] text-ink3">on “{posts[c.post] ?? `post #${c.post}`}” • {new Date(c.date).toLocaleString()}</span>
                <div className="ml-auto flex gap-1">
                  <button className="btn btn-soft !py-1 !px-2 text-[11.5px]" onClick={() => moderate(c.id, "approved")}><Check size={12} /> Approve</button>
                  <button className="btn btn-outline !py-1 !px-2 text-[11.5px]" onClick={() => moderate(c.id, "hold")}>Unapprove</button>
                  <button className="btn btn-outline !py-1 !px-2 text-[11.5px]" onClick={() => moderate(c.id, "spam")}>Spam</button>
                  <button className="btn btn-danger !py-1 !px-2 text-[11.5px]" onClick={async () => {
                    if (!confirm("Delete comment permanently?")) return;
                    const res = await wpApi.deleteComment(site, c.id);
                    if (res.ok) { push("info", "Deleted"); load(); } else push("error", "Failed", res.error);
                  }}><Trash2 size={12} /></button>
                </div>
              </div>
              <div className="mt-1.5 line-clamp-3 text-[12.5px] text-ink2" dangerouslySetInnerHTML={{ __html: c.content?.rendered ?? "" }} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── site info & limitations ── */
function SiteInfoPanel({ site }: { site: WpSite }) {
  const { push } = useToast();
  const [info, setInfo] = useState<{ name?: string; description?: string; namespaces?: string[]; timezone_string?: string } | null>(null);

  useEffect(() => {
    (async () => {
      const res = await wpApi.root(site);
      if (res.ok) setInfo(res.data as typeof info);
    })();
  }, [site]);

  const hasYoast = info?.namespaces?.some((n) => n.startsWith("yoast")) ?? false;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="card p-4">
        <div className="mb-2 text-[13px] font-bold">Site</div>
        <div className="grid grid-cols-[90px_1fr] gap-y-1.5 text-[12.5px]">
          <span className="text-ink3">Name</span><span>{info?.name ?? site.name}</span>
          <span className="text-ink3">Tagline</span><span>{info?.description ?? "—"}</span>
          <span className="text-ink3">URL</span><span className="break-all">{site.url}</span>
          <span className="text-ink3">User</span><span>{site.username}</span>
          <span className="text-ink3">Timezone</span><span>{info?.timezone_string ?? "site default"}</span>
          <span className="text-ink3">SEO plugin</span><span>{hasYoast ? "Yoast detected ✓" : "Not detected"}</span>
        </div>
        <button className="btn btn-outline mt-3" onClick={async () => {
          const res = await testSite(site);
          if (res.ok) push("success", "Connection OK", `Signed in as ${res.name}`);
          else push("error", "Failed", res.error);
        }}><ShieldAlert size={13} /> Test connection</button>
      </div>
      <div className="card p-4">
        <div className="mb-2 flex items-center gap-1.5 text-[13px] font-bold"><ShieldAlert size={14} className="text-warn" /> What the REST API can &amp; cannot do</div>
        <div className="space-y-2 text-[12.5px] leading-relaxed">
          <div>
            <span className="chip chip-brand !text-[10.5px]">Available</span>
            <p className="mt-1 text-ink2">Posts, pages, media, categories, tags, comments, users/me, scheduling (status=future), featured images, Yoast SEO data (read-only when plugin exposes it), export of content you can read.</p>
          </div>
          <div>
            <span className="chip !text-[10.5px]" style={{ background: "var(--danger-soft)", color: "var(--danger)" }}>Not available via REST</span>
            <p className="mt-1 text-ink2">Installing themes &amp; plugins, editing site settings (permalink structure, users, roles), core updates. Pinelabs deliberately does not show fake controls for these — they are impossible without a plugin on the site.</p>
          </div>
          <div>
            <span className="chip !text-[10.5px]" style={{ background: "var(--gold-soft)", color: "var(--gold)" }}>Security</span>
            <p className="mt-1 text-ink2">Credentials are Application Passwords (revocable, scoped), encrypted with AES-GCM and stored only in this browser. The relay server keeps no logs and stores nothing.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
