import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export const revalidate = 3600;
export const runtime = "nodejs";

const CACHE_HEADERS = {
  "cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
} as const;

export async function GET() {
  const isVercel = Boolean(process.env.VERCEL);
  const cachePath = path.join(process.cwd(), "public", "data", "cache_landslide.json");

  // The checked-in cache keeps the layer available on deployments where BIG is unreachable.
  if (fs.existsSync(cachePath)) {
    try {
      const cachedData = JSON.parse(fs.readFileSync(cachePath, "utf8"));
      if (cachedData && cachedData.type === "FeatureCollection") {
        return NextResponse.json(cachedData, { headers: CACHE_HEADERS });
      }
    } catch (e) {}
  }

  // Jika tidak ada cache, coba fetch dari BIG
  const baseUrl = "https://kspservices.big.go.id/satupeta/rest/services/PUBLIK/SUMBER_DAYA_ALAM_DAN_LINGKUNGAN/MapServer/13/query";
  const params = new URLSearchParams({
    where: "1=1",
    geometry: "109.3,-7.6,110.0,-7.1", // Bounding Box Banjarnegara
    geometryType: "esriGeometryEnvelope",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "*",
    outSR: "4326",
    f: "geojson"
  });

  try {
    const response = await fetch(`${baseUrl}?${params.toString()}`, { 
      signal: AbortSignal.timeout(10000), // Timeout 10 detik
      cache: 'no-store' 
    });
    
    if (!response.ok) {
        console.error("BIG API Error:", response.status, response.statusText);
        // Return kosong daripada error agar frontend tidak crash
        return NextResponse.json({ type: "FeatureCollection", features: [] });
    }
    
    const data = await response.json();
    
    if (!isVercel && data && data.features && data.features.length > 0) {
      try {
        const cachePath = path.join(process.cwd(), "public", "data", "cache_landslide.json");
        // Pastikan folder ada
        const dir = path.dirname(cachePath);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(cachePath, JSON.stringify(data));
      } catch (err) {
        console.error("Gagal menulis cache landslide:", err);
      }
    }
    
    return NextResponse.json(data, { headers: CACHE_HEADERS });
  } catch (error) {
    console.error("BIG API Fetch Failed:", error);
    // Return data kosong jika gagal total
    return NextResponse.json({ type: "FeatureCollection", features: [] }, { headers: CACHE_HEADERS });
  }
}
