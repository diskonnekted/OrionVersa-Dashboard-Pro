import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const revalidate = 3600;

const CACHE_HEADERS = {
  "cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
} as const;

const NO_STORE_HEADERS = {
  "cache-control": "no-store, max-age=0",
  pragma: "no-cache",
} as const;

function inBanjarnegaraBBox(lat: number, lng: number): boolean {
  return lat < -7.0 && lat > -7.6 && lng > 109.3 && lng < 110.0;
}

function inJavaBBox(lat: number, lng: number): boolean {
  return lat < -5.0 && lat > -10.5 && lng > 104.0 && lng < 115.5;
}

function coordsToPoint(coords: any): { lat: number; lng: number } | null {
  if (!coords) return null;
  if (Array.isArray(coords) && coords.length >= 2 && typeof coords[0] === "number" && typeof coords[1] === "number") {
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  }
  if (Array.isArray(coords) && coords.length > 0 && Array.isArray(coords[0])) {
    const ring = Array.isArray(coords[0]?.[0]) ? coords[0] : coords;
    let sumLat = 0;
    let sumLng = 0;
    let count = 0;
    ring.forEach((p: any) => {
      if (!Array.isArray(p) || p.length < 2) return;
      const lng = Number(p[0]);
      const lat = Number(p[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      sumLat += lat;
      sumLng += lng;
      count += 1;
    });
    if (count === 0) return null;
    return { lat: sumLat / count, lng: sumLng / count };
  }
  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const service = searchParams.get("service");

  try {
    if (service === "nasa") {
      const res = await fetch("https://eonet.gsfc.nasa.gov/api/v2.1/events?status=open&category=wildfires&limit=500", {
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return NextResponse.json([], { headers: NO_STORE_HEADERS });
      const json: any = await res.json();
      const events = Array.isArray(json?.events) ? json.events : [];
      const localPoints: any[] = [];
      const globalPoints: any[] = [];
      events.forEach((ev: any) => {
        const geoms = Array.isArray(ev?.geometries) ? ev.geometries : [];
        geoms.forEach((g: any) => {
          const p = coordsToPoint(g?.coordinates);
          if (!p) return;
          const item = {
            lat: p.lat,
            lng: p.lng,
            title: String(ev?.title || "Wildfire"),
            source: String(ev?.sources?.[0]?.url || "NASA EONET"),
            updated: String(g?.date || ev?.geometries?.[ev.geometries?.length - 1]?.date || ""),
          };
          globalPoints.push(item);
          if (inBanjarnegaraBBox(p.lat, p.lng)) localPoints.push(item);
        });
      });
      if (localPoints.length > 0) return NextResponse.json(localPoints, { headers: CACHE_HEADERS });
      return NextResponse.json(globalPoints.slice(0, 50), { headers: CACHE_HEADERS });
    }

    if (service === "nasa_landslide") {
      const url = "https://data.nasa.gov/resource/h9d8-u772.json?$limit=200&$order=event_date DESC&country_name=Indonesia";
      const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!res.ok) return NextResponse.json([], { headers: NO_STORE_HEADERS });
      const data: any[] = await res.json();
      const all = Array.isArray(data) ? data : [];
      const local = all.filter((l: any) => {
        const lat = Number(l?.latitude);
        const lng = Number(l?.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
        return inBanjarnegaraBBox(lat, lng);
      });
      if (local.length > 0) return NextResponse.json(local, { headers: CACHE_HEADERS });
      const java = all.filter((l: any) => {
        const lat = Number(l?.latitude);
        const lng = Number(l?.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
        return inJavaBBox(lat, lng);
      });
      if (java.length > 0) return NextResponse.json(java.slice(0, 100), { headers: CACHE_HEADERS });
      return NextResponse.json(all.slice(0, 100), { headers: CACHE_HEADERS });
    }

    if (service === "gdacs") {
      const res = await fetch("https://www.gdacs.org/gdacsapi/api/events/geteventlist/map?eventtype=EQ,FL,TC", {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return NextResponse.json([], { headers: NO_STORE_HEADERS });
      const data = await res.json();
      return NextResponse.json(data, { headers: CACHE_HEADERS });
    }

    return NextResponse.json({ error: "Service not found" }, { status: 400, headers: NO_STORE_HEADERS });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
