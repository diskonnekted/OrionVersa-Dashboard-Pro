import { NextResponse } from "next/server";

const LEGACY_ARCHIVE_BASE = "https://orionversapro.vercel.app/sungai/data/bencana-banjarnegara";

export async function GET(_request: Request, { params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  if (!/^20\d{2}$/.test(year)) return NextResponse.json({ error: "Invalid year" }, { status: 400 });

  try {
    const upstream = await fetch(`${LEGACY_ARCHIVE_BASE}-${year}.geojson`, {
      headers: { accept: "application/geo+json, application/json" },
      next: { revalidate: 3600 },
    });
    if (!upstream.ok) return NextResponse.json({ error: "Archive not available" }, { status: upstream.status });
    return NextResponse.json(await upstream.json(), {
      headers: { "cache-control": "public, max-age=3600, s-maxage=3600" },
    });
  } catch (error) {
    console.error(`Disaster archive proxy failed for ${year}`, error);
    return NextResponse.json({ error: "Archive service unavailable" }, { status: 502 });
  }
}
