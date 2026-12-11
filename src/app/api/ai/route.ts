/* Optional AI assistant endpoint. Enabled only when ZAI_API_KEY is set. */
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

interface AiBody { mode?: string; text?: string; target?: string }

const PROMPTS: Record<string, string> = {
  proofread: "You are a careful editor. Proofread the user's text (it may be Urdu, English or mixed). Fix spelling, grammar and punctuation only. Return ONLY the corrected text, preserving the original language, direction and formatting. Do not add commentary.",
  summarize: "Summarize the user's document in 3-5 concise bullet points, in the same language as the text. Return only the summary.",
  translate: "Translate the user's text into the requested target language. Preserve meaning and tone. Return only the translation.",
  rewrite: "Rewrite the user's text to be clearer and more professional, in the same language. Return only the rewritten text.",
  formula: "You are a spreadsheet formula expert. The user describes a calculation they want. Respond with a single best Excel/Google-Sheets-compatible formula (starting with =) plus one short sentence explaining it. Keep it compatible with standard functions (SUM, IF, VLOOKUP, COUNTIF, SUMIF, INDEX, MATCH...).",
  letter: "Write a professional letter/application in the user's language based on their request. Return only the letter text with clear paragraphs.",
};

export async function POST(req: NextRequest) {
  const key = process.env.ZAI_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "ai-not-configured", message: "AI features are not configured on this deployment. Add ZAI_API_KEY to enable them." },
      { status: 503 },
    );
  }
  let payload: AiBody;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const mode = payload.mode ?? "proofread";
  const text = (payload.text ?? "").slice(0, 12000);
  if (!text.trim()) return NextResponse.json({ error: "empty-text" }, { status: 400 });

  const base = process.env.ZAI_API_BASE || "https://api.z.ai/api/paas/v4";
  const model = process.env.AI_MODEL || "glm-4.6";
  const sys = PROMPTS[mode] ?? PROMPTS.proofread;
  const user = mode === "translate" ? `Target language: ${payload.target ?? "English"}\n\n${text}` : text;

  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: sys },
          { role: "user", content: user },
        ],
        temperature: 0.3,
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) {
      return NextResponse.json({ error: "provider-error", message: `AI provider returned ${res.status}` }, { status: 502 });
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const out = data.choices?.[0]?.message?.content ?? "";
    return NextResponse.json({ ok: true, text: out });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "AI request failed";
    return NextResponse.json({ error: "network", message: msg }, { status: 502 });
  }
}
