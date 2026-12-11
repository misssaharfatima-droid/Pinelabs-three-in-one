"use client";
/* WordPress REST API client.
   Security model:
   • Users connect with WordPress Application Passwords (never the admin password).
   • Credentials are AES-GCM encrypted with a device key and stored ONLY in this
     browser's IndexedDB. They are never persisted server-side.
   • Requests are relayed through /api/wp (a stateless pass-through) to avoid
     CORS restrictions; our server keeps no logs and stores nothing. */
import type { WpSite } from "./types";
import db, { uid } from "./db";

/* ── device-key encryption (AES-GCM) ── */
function deviceKeyB64(): string {
  let k = localStorage.getItem("pinelabs.devicekey");
  if (!k) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    k = btoa(String.fromCharCode(...bytes));
    localStorage.setItem("pinelabs.devicekey", k);
  }
  return k;
}
async function cryptoKey(): Promise<CryptoKey> {
  const raw = Uint8Array.from(atob(deviceKeyB64()), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function encSecret(plain: string): Promise<string> {
  const key = await cryptoKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plain)));
  const all = new Uint8Array(iv.length + enc.length);
  all.set(iv); all.set(enc, iv.length);
  return btoa(String.fromCharCode(...all));
}
export async function decSecret(blob: string): Promise<string> {
  const all = Uint8Array.from(atob(blob), (c) => c.charCodeAt(0));
  const iv = all.slice(0, 12);
  const data = all.slice(12);
  const key = await cryptoKey();
  const dec = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
  return new TextDecoder().decode(dec);
}

/* ── proxy call ── */
interface WpResponse<T = unknown> { ok: boolean; status: number; data: T; error?: string }

async function wpCall(site: WpSite, path: string, method: string = "GET", body?: unknown, headers?: Record<string, string>): Promise<WpResponse> {
  const auth = await decSecret(site.appPasswordEnc);
  const res = await fetch("/api/wp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: joinUrl(site.url, path), method, auth, body, headers }),
  });
  const out = await res.json() as WpResponse;
  if (out.status === 401) out.error = "Authentication failed — check the username and Application Password.";
  else if (out.status === 403) out.error = "Your Application Password does not have permission for this action.";
  else if (out.status === 404) out.error = "Not found — the WordPress REST endpoint was not available.";
  else if (out.status >= 500) out.error = "The WordPress site returned a server error.";
  return out;
}

function joinUrl(base: string, path: string): string {
  const b = base.replace(/\/+$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${b}${p}`;
}

const withQuery = (path: string, params: Record<string, string | number | undefined>) => {
  const q = Object.entries(params).filter(([, v]) => v !== undefined && v !== "");
  if (q.length === 0) return path;
  return `${path}?${q.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join("&")}`;
};

/* ── site management ── */
export async function discoverSite(urlInput: string): Promise<{ ok: boolean; name?: string; url?: string; error?: string }> {
  let base = urlInput.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(base)) base = `https://${base}`;
  try {
    const res = await fetch("/api/wp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: `${base}/wp-json`, method: "GET" }),
    });
    const out = await res.json() as WpResponse<{ name?: string; namespaces?: string[]; description?: string }>;
    if (!out.ok) return { ok: false, error: "Could not reach a WordPress REST API at that address. Is the site online and is /wp-json accessible?" };
    return { ok: true, name: out.data.name ?? out.data.description ?? base.replace(/^https?:\/\//, ""), url: base };
  } catch {
    return { ok: false, error: "Network error while contacting the site." };
  }
}

export async function saveSite(owner: string, url: string, username: string, appPassword: string, displayName: string): Promise<WpSite> {
  const appPasswordEnc = await encSecret(appPassword.trim());
  const rec: WpSite = { id: uid(), owner, url: url.replace(/\/+$/, ""), username: username.trim(), appPasswordEnc, name: displayName, createdAt: Date.now() };
  await db.sites.add(rec);
  return rec;
}

export async function listSites(owner: string): Promise<WpSite[]> {
  const rows = await db.sites.where("owner").equals(owner).toArray();
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function removeSite(id: string) {
  await db.sites.delete(id);
}

export async function testSite(site: WpSite): Promise<{ ok: boolean; name?: string; caps?: string[]; error?: string }> {
  const out = await wpCall(site, "/wp-json/wp/v2/users/me?context=edit");
  if (!out.ok) return { ok: false, error: out.error ?? "Authentication failed." };
  const d = out.data as { name?: string; roles?: string[] };
  return { ok: true, name: d.name, caps: d.roles };
}

/* ── content ── */
export interface WpPost {
  id: number; title: { rendered: string }; content: { rendered: string; raw?: string }; excerpt: { rendered: string };
  status: string; date: string; modified: string; link: string; slug: string; type: string;
  categories?: number[]; tags?: number[]; featured_media?: number; author?: number; yoast_head_json?: Record<string, unknown>;
  [k: string]: unknown;
}

export const wpApi = {
  me: (site: WpSite) => wpCall(site, "/wp-json/wp/v2/users/me?context=edit"),
  listPosts: (site: WpSite, params: { page?: number; per_page?: number; status?: string; search?: string; type?: "posts" | "pages" } = {}) =>
    wpCall(site, withQuery(`/wp-json/wp/v2/${params.type ?? "posts"}`, { page: params.page ?? 1, per_page: params.per_page ?? 12, status: params.status ?? "any", search: params.search, context: "edit", orderby: "modified" })),
  getPost: (site: WpSite, id: number, type: "posts" | "pages" = "posts") => wpCall(site, `/wp-json/wp/v2/${type}/${id}?context=edit`),
  createPost: (site: WpSite, payload: Record<string, unknown>, type: "posts" | "pages" = "posts") => wpCall(site, `/wp-json/wp/v2/${type}`, "POST", payload),
  updatePost: (site: WpSite, id: number, payload: Record<string, unknown>, type: "posts" | "pages" = "posts") => wpCall(site, `/wp-json/wp/v2/${type}/${id}`, "PUT", payload),
  deletePost: (site: WpSite, id: number, type: "posts" | "pages" = "posts") => wpCall(site, `/wp-json/wp/v2/${type}/${id}?force=false`, "DELETE"),
  listCategories: (site: WpSite) => wpCall(site, "/wp-json/wp/v2/categories?per_page=99&orderby=name"),
  createCategory: (site: WpSite, name: string) => wpCall(site, "/wp-json/wp/v2/categories", "POST", { name }),
  listTags: (site: WpSite) => wpCall(site, "/wp-json/wp/v2/tags?per_page=99&orderby=name"),
  createTag: (site: WpSite, name: string) => wpCall(site, "/wp-json/wp/v2/tags", "POST", { name }),
  listMedia: (site: WpSite, page = 1) => wpCall(site, `/wp-json/wp/v2/media?per_page=24&page=${page}&media_type=image`),
  uploadMedia: async (site: WpSite, file: File) => {
    const b64 = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    return wpCall(site, "/wp-json/wp/v2/media", "POST", {
      __binary: b64.split(",")[1],
      filename: file.name,
      mime: file.type,
    }, { "Content-Disposition": `attachment; filename="${encodeURIComponent(file.name)}"` });
  },
  updateMedia: (site: WpSite, id: number, payload: Record<string, unknown>) => wpCall(site, `/wp-json/wp/v2/media/${id}`, "PUT", payload),
  deleteMedia: (site: WpSite, id: number) => wpCall(site, `/wp-json/wp/v2/media/${id}?force=true`, "DELETE"),
  listComments: (site: WpSite, page = 1) => wpCall(site, `/wp-json/wp/v2/comments?per_page=20&page=${page}&orderby=date`),
  setCommentStatus: (site: WpSite, id: number, status: string) => wpCall(site, `/wp-json/wp/v2/comments/${id}`, "PUT", { status }),
  deleteComment: (site: WpSite, id: number) => wpCall(site, `/wp-json/wp/v2/comments/${id}?force=true`, "DELETE"),
  root: (site: WpSite) => wpCall(site, "/wp-json"),
};

export type { WpSite };
