import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ ok: true, app: "Pinelabs", modules: ["docs", "sheets", "wordpress"], time: new Date().toISOString() });
}
