/* Stateless WordPress proxy: forwards authenticated REST calls from the
   browser to the user's own WordPress site (avoids CORS). Nothing is stored,
   logged or cached server-side. */
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ProxyBody {
  url?: string;
  method?: string;
  auth?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export async function POST(req: NextRequest) {
  let payload: ProxyBody;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body" }, { status: 400 });
  }

  const { url, method = "GET", auth, body, headers = {} } = payload;
  if (!url || typeof url !== "string") {
    return NextResponse.json({ ok: false, error: "Missing target URL" }, { status: 400 });
  }
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid URL" }, { status: 400 });
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") {
    return NextResponse.json({ ok: false, error: "Only http(s) URLs are allowed" }, { status: 400 });
  }
  // block obvious internal targets
  const host = target.hostname;
  if (host === "localhost" || host === "0.0.0.0" || host.endsWith(".local") || /^169\.254\.|^10\.|^192\.168\./.test(host)) {
    return NextResponse.json({ ok: false, error: "Internal addresses are not allowed" }, { status: 400 });
  }

  const fwdHeaders: Record<string, string> = {
    "Accept": "application/json",
    "User-Agent": "Pinelabs-Office-Suite/1.0 (+wordpress-integration)",
    ...Object.fromEntries(Object.entries(headers).filter(([k]) => k.toLowerCase() !== "host")),
  };
  if (auth) fwdHeaders["Authorization"] = `Basic ${auth}`;

  let outBody: BodyInit | undefined;
  if (method !== "GET" && method !== "HEAD") {
    if (body && typeof body === "object" && "__binary" in (body as Record<string, unknown>)) {
      // binary upload (media)
      const { __binary, filename, mime } = body as { __binary: string; filename?: string; mime?: string };
      outBody = Uint8Array.from(atob(__binary), (c) => c.charCodeAt(0));
      fwdHeaders["Content-Type"] = mime || "application/octet-stream";
      if (filename) fwdHeaders["Content-Disposition"] = `attachment; filename="${filename}"`;
    } else if (body !== undefined) {
      outBody = JSON.stringify(body);
      fwdHeaders["Content-Type"] = "application/json";
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const upstream = await fetch(target.toString(), {
      method,
      headers: fwdHeaders,
      body: outBody,
      redirect: "follow",
      signal: controller.signal,
    });
    const text = await upstream.text();
    let data: unknown = text;
    try { data = JSON.parse(text); } catch { /* keep raw */ }
    return NextResponse.json({ ok: upstream.ok, status: upstream.status, data }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    const msg = e instanceof Error ? (e.name === "AbortError" ? "The site took too long to respond (timeout)." : `Connection failed: ${e.message}`) : "Connection failed";
    return NextResponse.json({ ok: false, status: 0, error: msg }, { status: 200 });
  } finally {
    clearTimeout(timer);
  }
}
