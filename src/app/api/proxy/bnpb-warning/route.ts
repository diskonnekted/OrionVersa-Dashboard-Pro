import { NextResponse } from "next/server";

const BNPB_WARNING_URL = "https://peringatandini.bnpb.go.id/api/public/data/bmkg-warning/period";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const period = url.searchParams.get("period") || "harian";
  const date = url.searchParams.get("date") || new Date().toISOString().slice(0, 10);

  if (!["harian", "bulanan"].includes(period) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Invalid period or date" }, { status: 400 });
  }

  try {
    const upstream = await fetch(`${BNPB_WARNING_URL}?period=${period}&date=${date}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!upstream.ok) {
      return NextResponse.json({ error: `BNPB returned ${upstream.status}` }, { status: 502 });
    }

    const payload = await upstream.json();
    return NextResponse.json(payload, {
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    console.error("BNPB warning proxy error", error);
    return NextResponse.json({ error: "BNPB warning service unavailable" }, { status: 502 });
  }
}
