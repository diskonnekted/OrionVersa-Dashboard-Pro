import { NextResponse } from "next/server";
import { getSessionUser } from "../../../../lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
} as const;

export async function GET(request: Request) {
  const user = await getSessionUser(request);
  return NextResponse.json({ user }, { headers: NO_STORE_HEADERS });
}
