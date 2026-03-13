import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const NO_STORE = {
  "cache-control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  pragma: "no-cache",
  expires: "0",
} as const;

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const runtime = "nodejs";

function parseBBox(bbox: string | null) {
  if (!bbox) return { w: 109.3, s: -7.6, e: 110.0, n: -7.1 };
  const parts = bbox.split(",").map(Number);
  if (parts.length === 4 && parts.every(v => Number.isFinite(v))) {
    return { w: parts[0], s: parts[1], e: parts[2], n: parts[3] };
  }
  return { w: 109.3, s: -7.6, e: 110.0, n: -7.1 };
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const bbox = parseBBox(url.searchParams.get("bbox"));
    const token = process.env.APP_EEARS_TOKEN || process.env.APPEEARS_TOKEN;
    if (!token) {
      const p = path.join(process.cwd(), "public", "data", "grace_bna_sample.json");
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, "utf8");
        const json = JSON.parse(raw);
        return NextResponse.json({ bbox, source: "sample", items: json.items || [] }, { headers: NO_STORE });
      }
      return NextResponse.json({ bbox, source: "sample", items: [] }, { headers: NO_STORE });
    }
    return NextResponse.json({ bbox, source: "appeears_pending", items: [] }, { headers: NO_STORE });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500, headers: NO_STORE });
  }
}

