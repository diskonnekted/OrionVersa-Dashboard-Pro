import { NextResponse } from "next/server";

export const runtime = "nodejs";

const CACHE_HEADERS = {
  "cache-control": "public, s-maxage=1800, stale-while-revalidate=3600",
} as const;

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latitudes = (searchParams.get("latitude") || "").split(",").map(Number);
  const longitudes = (searchParams.get("longitude") || "").split(",").map(Number);

  if (!latitudes.length || latitudes.length !== longitudes.length || latitudes.some(value => !Number.isFinite(value)) || longitudes.some(value => !Number.isFinite(value))) {
    return NextResponse.json({ error: "Koordinat tidak valid" }, { status: 400 });
  }

  const end = new Date();
  end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 6);
  const startDate = isoDate(start);
  const endDate = isoDate(end);
  const url = new URL("https://archive-api.open-meteo.com/v1/archive");
  url.searchParams.set("latitude", latitudes.join(","));
  url.searchParams.set("longitude", longitudes.join(","));
  url.searchParams.set("start_date", startDate);
  url.searchParams.set("end_date", endDate);
  url.searchParams.set("daily", "precipitation_sum");
  url.searchParams.set("timezone", "Asia/Jakarta");

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      headers: { Accept: "application/json" },
      next: { revalidate: 1800 },
    });
    if (!response.ok) return NextResponse.json({ available: false, startDate, endDate, values: [] }, { headers: CACHE_HEADERS });
    const payload: any = await response.json();
    const records = Array.isArray(payload) ? payload : [payload];
    const values = records.map(record => {
      const daily = Array.isArray(record?.daily?.precipitation_sum) ? record.daily.precipitation_sum : [];
      const valid = daily.filter((value: any) => Number.isFinite(Number(value))).map(Number);
      return valid.length === 0 ? null : Number(valid.reduce((sum: number, value: number) => sum + value, 0).toFixed(1));
    });
    return NextResponse.json({ available: values.some(value => value !== null), startDate, endDate, values }, { headers: CACHE_HEADERS });
  } catch {
    return NextResponse.json({ available: false, startDate, endDate, values: [] }, { headers: CACHE_HEADERS });
  }
}
