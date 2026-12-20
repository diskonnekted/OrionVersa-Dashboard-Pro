import { NextResponse } from "next/server";
import { buildClearedSessionCookie } from "../../../../lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
} as const;

export async function POST(request: Request) {
  const forwarded = request.headers.get("x-forwarded-proto");
  const secure = forwarded ? forwarded.split(",")[0].trim() === "https" : new URL(request.url).protocol === "https:";
  const response = NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  response.headers.append("set-cookie", buildClearedSessionCookie(secure));
  return response;
}
