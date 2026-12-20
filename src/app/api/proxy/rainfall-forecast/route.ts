import { NextResponse } from "next/server";

export const runtime = "nodejs";

const CACHE_HEADERS = {
  "cache-control": "public, s-maxage=900, stale-while-revalidate=1800",
} as const;

const ERROR_HEADERS = {
  "cache-control": "no-store",
} as const;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latitudes = (searchParams.get("latitude") || "").split(",").map(Number);
  const longitudes = (searchParams.get("longitude") || "").split(",").map(Number);

  if (!latitudes.length || latitudes.length !== longitudes.length || latitudes.some(value => !Number.isFinite(value)) || longitudes.some(value => !Number.isFinite(value))) {
    return NextResponse.json({ error: "Koordinat tidak valid" }, { status: 400 });
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", latitudes.join(","));
  url.searchParams.set("longitude", longitudes.join(","));
  url.searchParams.set("daily", "precipitation_sum,rain_sum,precipitation_probability_max");
  url.searchParams.set("timezone", "Asia/Jakarta");
  url.searchParams.set("forecast_days", "7");

  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      headers: { Accept: "application/json" },
      next: { revalidate: 900 },
    });
    if (!response.ok) {
      console.warn(`[rainfall-forecast] Upstream HTTP ${response.status}`);
      return NextResponse.json({ available: false, values: [] }, { status: 502, headers: ERROR_HEADERS });
    }
    const payload: any = await response.json();
    const records = Array.isArray(payload) ? payload : [payload];
    const values = records.map(record => ({
      dates: Array.isArray(record?.daily?.time) ? record.daily.time : [],
      precipitation: Array.isArray(record?.daily?.precipitation_sum) ? record.daily.precipitation_sum : [],
      rain: Array.isArray(record?.daily?.rain_sum) ? record.daily.rain_sum : [],
      probability: Array.isArray(record?.daily?.precipitation_probability_max) ? record.daily.precipitation_probability_max : [],
    }));
    return NextResponse.json({ available: values.length > 0, values }, { headers: CACHE_HEADERS });
  } catch (error) {
    console.warn("[rainfall-forecast] Upstream gagal:", error);
    return NextResponse.json({ available: false, values: [] }, { status: 502, headers: ERROR_HEADERS });
  }
}
