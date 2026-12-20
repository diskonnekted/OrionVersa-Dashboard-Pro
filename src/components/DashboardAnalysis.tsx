"use client";
import { useEffect, useMemo, useState, useRef } from "react";
import { MapContainer, TileLayer, GeoJSON, ZoomControl, useMap, ScaleControl, Marker, Popup, Polyline, Circle } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import * as turf from "@turf/turf";
import { 
  Loader2, BrainCircuit, ShieldAlert, MapPin, Zap, AlertTriangle, 
  Activity, Milestone, Navigation, Flame, Globe, Building2,
  TrendingUp, Mountain, Map as MapIcon, Droplets, Ruler, Layers
} from "lucide-react";

async function fetchJsonSafe<T>(url: string, fallback: T): Promise<T> {
  try {
    const hasQuery = url.includes("?");
    const urlWithBuster = `${url}${hasQuery ? "&" : "?"}_ts=${Date.now()}`;
    const res = await fetch(urlWithBuster, {
      cache: "no-store",
      headers: {
        pragma: "no-cache",
        "cache-control": "no-cache",
      },
    });
    if (!res.ok) return fallback;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("json")) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

const TOOLS = [
  { id: "stats", title: "Profil Risiko Desa", icon: "fa-chart-pie", desc: "Statistik bencana & kerentanan per desa.", type: "Micro Analysis" },
  { id: "hazard_scale", title: "Skala Bahaya Desa", icon: "fa-layer-group", desc: "Weighted overlay longsor & banjir per desa.", type: "Weighted Overlay" },
  { id: "infra_vulnerability", title: "Kerentanan Infrastruktur", icon: "fa-road-barrier", desc: "Cek jalan & gedung di zona bahaya.", type: "Intersection" },
  { id: "landslide_risk", title: "Risiko Longsor (NASA)", icon: "fa-hill-rockslide", desc: "Katalog NASA + Hujan + Tanah.", type: "Multi-Source" },
  { id: "hotspot", title: "Hotspot Bencana", icon: "fa-fire", desc: "Zona merah akumulasi kejadian.", type: "Density" },
  { id: "groundwater", title: "GRACE‑FO Air Tanah", icon: "fa-droplet", desc: "Anomali simpanan air total (regional).", type: "Satellite" },
  { id: "slope_vulnerability", title: "Analisis Lereng Terjal", icon: "fa-mountain-sun", desc: "Deteksi pemukiman di lereng > 40°.", type: "Topography" },
  { id: "bnpb_warning", title: "Peringatan Dini BNPB", icon: "fa-triangle-exclamation", desc: "Status peringatan BMKG per kecamatan.", type: "BNPB / BMKG" },
  { id: "nasa_fire", title: "Satelit Hotspot", icon: "fa-satellite", desc: "Titik panas thermal (NASA FIRMS).", type: "Satellite" },
  { id: "weather_risk", title: "Prediksi Cuaca", icon: "fa-cloud-showers-heavy", desc: "Analisis curah hujan 7 hari.", type: "Open-Meteo" },
  { id: "earthquake", title: "Gempa Terkini", icon: "fa-house-crack", desc: "Pantauan gempa terbaru (BMKG).", type: "BMKG API" }
];

const DISASTER_YEARS = ["2026", "2025", "2024", "2023", "2022", "2021"];

const DISASTER_MAP: Record<string, { color: string, icon: string }> = {
  "Longsor": { color: "#a855f7", icon: "fa-hill-rockslide" },
  "Banjir": { color: "#3b82f6", icon: "fa-house-flood-water" },
  "Kebakaran": { color: "#ef4444", icon: "fa-fire" },
  "Angin Kencang": { color: "#06b6d4", icon: "fa-wind" },
  "Gempa Bumi": { color: "#f59e0b", icon: "fa-house-crack" },
  "Tanah Longsor": { color: "#a855f7", icon: "fa-hill-rockslide" },
  "Rumah Roboh": { color: "#64748b", icon: "fa-house" },
  "Kecelakaan": { color: "#f97316", icon: "fa-car-burst" },
  "Orang Hilang": { color: "#6366f1", icon: "fa-person-circle-question" },
  "Kekeringan": { color: "#eab308", icon: "fa-sun" },
  "Pohon Tumbang": { color: "#16a34a", icon: "fa-tree" },
  "Letusan Gunung Api": { color: "#dc2626", icon: "fa-volcano" },
  "Petir": { color: "#facc15", icon: "fa-bolt" },
  "Tidak Terklasifikasi": { color: "#94a3b8", icon: "fa-circle-question" }
};

// Soil danger level mapping based on characteristics
const SOIL_DANGER_MAP: Record<string, { level: string, color: string, risk: string, icon: string }> = {
  "Litosol": { level: "TINGGI", color: "#ef4444", risk: "Rentan longsor, drainase buruk", icon: "fa-triangle-exclamation" },
  "Asosiasi Litosol": { level: "TINGGI", color: "#ef4444", risk: "Rentan longsor, drainase buruk", icon: "fa-triangle-exclamation" },
  "Mediterran": { level: "SEDANG", color: "#f59e0b", risk: "Stabil tapi bisa jenuh air", icon: "fa-circle-exclamation" },
  "Regosol": { level: "SEDANG", color: "#f59e0b", risk: "Tanah muda, erosi sedang", icon: "fa-circle-exclamation" },
  "Aluvial": { level: "RENDAH", color: "#10b981", risk: "Dataran rendah, rawan banjir", icon: "fa-check-circle" },
  "Andosol": { level: "RENDAH", color: "#10b981", risk: "Subur, drainase baik", icon: "fa-check-circle" },
  "Latosol": { level: "RENDAH", color: "#10b981", risk: "Stabil, cocok untuk bangunan", icon: "fa-check-circle" },
  "Grumosol": { level: "SEDANG", color: "#f59e0b", risk: "Mengembang saat hujan", icon: "fa-circle-exclamation" },
  "Podzolik": { level: "TINGGI", color: "#ef4444", risk: "Tingkat kesuburan rendah", icon: "fa-triangle-exclamation" },
  "Organosol": { level: "TINGGI", color: "#ef4444", risk: "Tanah gambut, daya dukung rendah", icon: "fa-triangle-exclamation" },
  "Renzina": { level: "TINGGI", color: "#ef4444", risk: "Tipis, di daerah kapur", icon: "fa-triangle-exclamation" },
};

function getSoilDangerLevel(soilName: string) {
  if (!soilName || soilName === "N/A") return { level: "N/A", color: "#6b7280", risk: "Data tidak tersedia", icon: "fa-question-circle" };
  
  const normalizedName = soilName.toLowerCase().replace(/mediteran/g, "mediterran");
  for (const [key, value] of Object.entries(SOIL_DANGER_MAP)) {
    if (normalizedName.includes(key.toLowerCase())) {
      return value;
    }
  }
  
  // Default for unknown soil types
  return { level: "UNKNOWN", color: "#6b7280", risk: "Karakteristik tidak diketahui", icon: "fa-question-circle" };
}

function hazardClass(score: number) { return score >= 3.7 ? "Tinggi" : score >= 2.4 ? "Sedang" : "Rendah"; }
function hazardColor(level: string) { return level === "Tinggi" ? "#dc2626" : level === "Sedang" ? "#f59e0b" : "#16a34a"; }
function escapePopupHtml(value: any) {
  return String(value ?? "").replace(/[&<>\"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '\"': "&quot;", "'": "&#39;" }[character] || character));
}
function normalizeDistrictName(value: any) {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function districtVillageValue(value: any) {
  const text = String(value ?? "").trim();
  return /^kec\.?/i.test(text) ? text : `Kec.${text}`;
}

function DistrictNavigation({ districts, villages, selectedDistrict, selectedVillage, onSelect }: { districts: any; villages: any; selectedDistrict: string | null; selectedVillage: string | null; onSelect: (value: string | null) => void }) {
  const map = useMap();
  useEffect(() => {
    if (!selectedDistrict && districts?.features?.length) {
      map.fitBounds(L.geoJSON(districts).getBounds(), { padding: [24, 24] });
      return;
    }
    if (!selectedDistrict || !selectedVillage || !villages?.features?.length) return;
    const village = villages.features.find((feature: any) => normalizeDistrictName(feature.properties?.Kecamatan) === normalizeDistrictName(districtVillageValue(selectedDistrict)) && String(feature.properties?.Nama_Desa_ || feature.properties?.NAMA_DESA || "").trim() === selectedVillage);
    if (village) map.fitBounds(L.geoJSON(village).getBounds(), { padding: [24, 24], maxZoom: 15 });
  }, [map, districts, villages, selectedDistrict, selectedVillage]);
  if (!districts?.features?.length) return null;
  return (
    <GeoJSON
      key={`districts-${selectedDistrict || "all"}`}
      data={districts}
      style={(feature: any) => {
        const isSelected = selectedDistrict && normalizeDistrictName(feature?.properties?.kecamatan) === normalizeDistrictName(selectedDistrict);
        return {
          color: isSelected ? "#16303d" : "#5a656c",
          weight: isSelected ? 2.2 : 0.9,
          opacity: 0.9,
          fillColor: "#ffffff",
          fillOpacity: isSelected ? 0.08 : 0,
          dashArray: isSelected ? undefined : "4 3",
        };
      }}
      onEachFeature={(feature: any, layer: L.Layer) => {
        const district = String(feature.properties?.kecamatan || "").trim();
        layer.bindTooltip(district, { sticky: true, direction: "top", opacity: 0.9 });
        layer.on({
          mouseover: () => (layer as any).setStyle({ weight: 1.6, color: "#5c666d" }),
          mouseout: () => (layer as any).setStyle({ weight: selectedDistrict && normalizeDistrictName(selectedDistrict) === normalizeDistrictName(district) ? 2.2 : 0.9, color: selectedDistrict && normalizeDistrictName(selectedDistrict) === normalizeDistrictName(district) ? "#16303d" : "#5a656c" }),
          click: () => {
            onSelect(district);
            if ("getBounds" in layer && typeof (layer as any).getBounds === "function") {
              map.fitBounds((layer as any).getBounds(), { padding: [24, 24] });
            }
          },
        });
      }}
    />
  );
}
function slopeClass(score: number) { return score < 8 ? 1 : score < 15 ? 2 : score < 25 ? 3 : score < 40 ? 4 : 5; }
function riverClass(distanceMeters: number) { return distanceMeters <= 50 ? 5 : distanceMeters <= 100 ? 4 : distanceMeters <= 250 ? 3 : 1; }
function soilName(properties: any) {
  return String(properties?.MACAM_TANA || properties?.JENIS_TANAH || properties?.jenis_tanah || properties?.soil_type || "").trim();
}

function soilSampleAtPoint(point: any, soils: any) {
  const feature = soils?.features?.find((soil: any) => {
    try {
      return turf.booleanPointInPolygon(point, soil);
    } catch {
      return false;
    }
  });
  if (!feature) return null;
  return {
    name: soilName(feature.properties),
    properties: feature.properties || {},
  };
}

function dominantSoilForVillage(village: any, soils: any, samplePoints: any[]) {
  const counts = new Map<string, { count: number; sample: any }>();
  samplePoints.forEach((point) => {
    const soil = soilSampleAtPoint(point, soils);
    if (!soil?.name) return;
    const key = soil.name.toLowerCase();
    const current = counts.get(key) || { count: 0, sample: soil };
    current.count += 1;
    counts.set(key, current);
  });
  const dominant = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  if (!dominant) return { name: "N/A", properties: {}, coverage: 0 };
  return {
    ...dominant.sample,
    coverage: Math.round((dominant.count / Math.max(samplePoints.length, 1)) * 100),
  };
}

const BANJARNEGARA_SOIL_SCORES: Record<string, { landslide: number; flood: number }> = {
  "litosol": { landslide: 5, flood: 2 },
  "mediteran": { landslide: 3, flood: 3 },
  "regosol": { landslide: 4, flood: 4 },
  "aluvial": { landslide: 2, flood: 5 },
  "andosol": { landslide: 2, flood: 2 },
  "latosol": { landslide: 2, flood: 2 },
  "grumusol": { landslide: 3, flood: 4 },
  "glei humus": { landslide: 2, flood: 5 },
};

function soilScores(properties: any) {
  const name = soilName(properties).toLowerCase();
  if (!name) return null;

  // A composite polygon inherits the highest relevant component score.
  const matches = Object.entries(BANJARNEGARA_SOIL_SCORES).filter(([key]) => name.includes(key));
  if (!matches.length) return { landslide: 3, flood: 3 };
  return {
    landslide: Math.max(...matches.map(([, score]) => score.landslide)),
    flood: Math.max(...matches.map(([, score]) => score.flood)),
  };
}

type RainfallRecord = { total: number | null; score: number | null };
type RainfallPeriod = { startDate: string; endDate: string };

function rainfallScore(total: number | null) {
  if (total === null || !Number.isFinite(total)) return null;
  if (total < 10) return 1;
  if (total < 25) return 2;
  if (total < 50) return 3;
  if (total < 100) return 4;
  return 5;
}

function disasterFrequencyScore(count: number) {
  if (count <= 0) return 1;
  if (count === 1) return 2;
  if (count === 2) return 3;
  if (count <= 5) return 4;
  return 5;
}

type HistoricalDisasterStats = { count: number; score: number; byType: Record<string, number>; sourceLevel: "desa" | "kecamatan" };

function emptyHistoricalStats(sourceLevel: "desa" | "kecamatan" = "desa"): HistoricalDisasterStats {
  return { count: 0, score: 1, byType: {}, sourceLevel };
}

function addHistoricalDisaster(stats: HistoricalDisasterStats, disaster: any) {
  stats.count += 1;
  const type = String(disaster.properties?.event_type || disaster.properties?.jenis_bencana || "Tidak Terklasifikasi").trim();
  stats.byType[type] = (stats.byType[type] || 0) + 1;
  stats.score = disasterFrequencyScore(stats.count);
}

function buildHistoricalDisasterStats(villages: any, districts: any, disasters: any[]) {
  const villageStats = villages.features.map(() => emptyHistoricalStats("desa"));
  const districtStats = new Map<string, HistoricalDisasterStats>();
  districts?.features?.forEach((feature: any) => districtStats.set(normalizeDistrictName(feature.properties?.kecamatan), emptyHistoricalStats("kecamatan")));
  disasters.forEach(disaster => {
    if (disaster?.geometry?.type !== "Point") return;
    try {
      const villageIndex = villages.features.findIndex((village: any) => turf.booleanPointInPolygon(disaster, village));
      const district = districts?.features?.find((feature: any) => turf.booleanPointInPolygon(disaster, feature));
      const key = normalizeDistrictName(district?.properties?.kecamatan);
      if (key && districtStats.has(key)) addHistoricalDisaster(districtStats.get(key)!, disaster);
      if (villageIndex >= 0) addHistoricalDisaster(villageStats[villageIndex], disaster);
    } catch { /* ignore malformed disaster geometry */ }
  });
  return { villageStats, districtStats };
}

async function calculateHazardScale(villages: any, dem: any, rivers: any, soils: any, rainfallByIndex: RainfallRecord[], rainfallPeriod: RainfallPeriod, historicalStats: HistoricalDisasterStats[], districtStats: Map<string, HistoricalDisasterStats>, onProgress: (value: number) => void, onStage: (value: string) => void, stopped: () => boolean) {
  onStage("Menyiapkan DEM, sungai, tanah, dan curah hujan historis...");
  onProgress(1);
  await new Promise(resolve => setTimeout(resolve, 0));
  const [minLon, minLat, maxLon, maxLat] = dem.bounds as number[];
  const rows = Number(dem.rows), cols = Number(dem.cols), grid = dem.grid as number[][], nodata = Number(dem.nodata);
  const lonStep = (maxLon - minLon) / Math.max(cols - 1, 1), latStep = (maxLat - minLat) / Math.max(rows - 1, 1);
  const riverLines = turf.flatten(rivers).features.filter((feature: any) => feature.geometry?.type === "LineString");
  const simpleRivers = riverLines.length > 120 ? riverLines.filter((_line: any, index: number) => index % Math.ceil(riverLines.length / 120) === 0) : riverLines;
  const sampleSlope = (lon: number, lat: number): number | null => {
    const col = Math.round((lon - minLon) / lonStep), row = Math.round((maxLat - lat) / latStep);
    if (row < 1 || row >= rows - 1 || col < 1 || col >= cols - 1) return null;
    const z = (r: number, c: number) => Number(grid[r]?.[c]);
    const n = [z(row - 1, col - 1), z(row - 1, col), z(row - 1, col + 1), z(row, col - 1), z(row, col), z(row, col + 1), z(row + 1, col - 1), z(row + 1, col), z(row + 1, col + 1)];
    if (n.some(value => !Number.isFinite(value) || value === nodata)) return null;
    const [z00, z01, z02, z10, , z12, z20, z21, z22] = n;
    const x = Math.abs(lonStep * 111320 * Math.cos((lat * Math.PI) / 180)), y = Math.abs(latStep * 110540);
    const dx = ((z02 + 2 * z12 + z22) - (z00 + 2 * z10 + z20)) / (8 * x), dy = ((z20 + 2 * z21 + z22) - (z00 + 2 * z01 + z02)) / (8 * y);
    return Math.atan(Math.sqrt(dx * dx + dy * dy)) * 180 / Math.PI;
  };
  const nearestRiverDistance = (point: any) => {
    let nearest = 10000;
    simpleRivers.forEach((line: any) => { try { nearest = Math.min(nearest, turf.pointToLineDistance(point, line, { units: "meters" })); } catch { /* malformed geometry */ } });
    return nearest;
  };
  const output: any[] = [];
  const totalVillages = villages.features.length;
  onStage(`Menghitung faktor lereng, tanah, dan sungai untuk ${totalVillages} desa...`);
  await new Promise(resolve => setTimeout(resolve, 0));
  for (let index = 0; index < totalVillages; index++) {
    if (stopped()) break;
    const percent = Math.min(99, Math.round((index / totalVillages) * 100));
    onProgress(percent);
    onStage(`Desa ${index + 1}/${totalVillages}: menghitung faktor lereng, tanah, sungai, dan histori bencana...`);
    await new Promise(resolve => setTimeout(resolve, 0));
    const village = villages.features[index], bbox = turf.bbox(village), centroid = turf.centroid(village), samples: any[] = [centroid];
    for (let row = 0; row < 8; row++) for (let col = 0; col < 6; col++) {
      const point = turf.point([bbox[0] + ((col + 0.5) / 6) * (bbox[2] - bbox[0]), bbox[1] + ((row + 0.5) / 8) * (bbox[3] - bbox[1])]);
      try { if (turf.booleanPointInPolygon(point, village)) samples.push(point); } catch { /* invalid polygon */ }
    }
    const values: any[] = [];
    samples.forEach(point => {
      const slope = sampleSlope(point.geometry.coordinates[0], point.geometry.coordinates[1]);
      if (slope === null) return;
      const soilFeature = soils.features.find((feature: any) => { try { return turf.booleanPointInPolygon(point, feature); } catch { return false; } });
      const soil = soilFeature ? soilScores(soilFeature.properties) : null;
      const riverDistance = nearestRiverDistance(point);
      values.push({
        slope: slopeClass(slope),
        river: riverClass(riverDistance),
        river_distance: riverDistance,
        soil_landslide: soil?.landslide ?? 3,
        soil_flood: soil?.flood ?? 3,
        soil_name: soilFeature ? soilName(soilFeature.properties) : "Data tanah tidak tersedia",
        soil_found: soil !== null,
      });
    });
    const rainfall = rainfallByIndex[index] || { total: null, score: null };
    const villageHistorical = historicalStats[index] || emptyHistoricalStats();
    const districtHistorical = districtStats.get(normalizeDistrictName(village.properties?.Kecamatan));
    const historical = villageHistorical.count > 0 ? villageHistorical : (districtHistorical || villageHistorical);
    if (historical !== villageHistorical) historical.sourceLevel = "kecamatan";
    const hasRainfall = rainfall.score !== null;
    const historyWeight = 0.10;
    const rainfallWeight = hasRainfall ? 0.15 : 0;
    const landslide = values.length ? values.map(value => value.slope * (hasRainfall ? 0.375 : 0.45) + value.soil_landslide * (hasRainfall ? 0.225 : 0.27) + value.river * (hasRainfall ? 0.15 : 0.18) + historical.score * historyWeight + (rainfall.score || 0) * rainfallWeight) : [3];
    const flood = values.length ? values.map(value => value.slope * (hasRainfall ? 0.15 : 0.18) + value.soil_flood * (hasRainfall ? 0.15 : 0.18) + value.river * (hasRainfall ? 0.45 : 0.54) + historical.score * historyWeight + (rainfall.score || 0) * rainfallWeight) : [3];
    const averageFactor = (key: string) => values.length ? values.reduce((sum, value) => sum + value[key], 0) / values.length : 3;
    const averageDistance = values.length ? values.reduce((sum, value) => sum + value.river_distance, 0) / values.length : 10000;
    const average = (scores: number[]) => scores.reduce((sum, value) => sum + value, 0) / scores.length;
    const atRisk = (scores: number[]) => scores.filter(score => score >= 3.7).length / scores.length * 100;
    const landslideAvg = average(landslide), floodAvg = average(flood);
    const soilCounts = new Map<string, number>();
    values.forEach(value => soilCounts.set(value.soil_name, (soilCounts.get(value.soil_name) || 0) + 1));
    const dominantSoil = [...soilCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "Data tanah tidak tersedia";
    const soilCoverage = values.length ? values.filter(value => value.soil_found).length / values.length * 100 : 0;
    onStage(`Desa ${index + 1}/${totalVillages}: menyusun skor dan hasil...`);
    await new Promise(resolve => setTimeout(resolve, 0));
    output.push({ ...village, properties: {
      ...village.properties,
      hazard_rainfall_7d_mm: rainfall.total === null ? null : Number(rainfall.total.toFixed(1)),
      hazard_rainfall_7d_score: rainfall.score,
      hazard_rainfall_7d_start: rainfallPeriod.startDate,
      hazard_rainfall_7d_end: rainfallPeriod.endDate,
      hazard_rainfall_7d_source: rainfall.total === null ? "Tidak tersedia dari Open-Meteo Archive" : "Open-Meteo Archive (data historis)",
      hazard_historical_disaster_count: historical.count,
      hazard_historical_disaster_score: historical.score,
      hazard_historical_disaster_by_type: JSON.stringify(historical.byType),
      hazard_historical_disaster_period: "2021-2026",
      hazard_historical_disaster_source: `Arsip bencana repository Banjarnegara · agregasi per ${historical.sourceLevel}`,
      hazard_landslide_avg: Number(landslideAvg.toFixed(2)), hazard_landslide_max: Number(Math.max(...landslide).toFixed(2)), hazard_landslide_level: hazardClass(landslideAvg), hazard_landslide_area: Number(atRisk(landslide).toFixed(1)), hazard_flood_avg: Number(floodAvg.toFixed(2)), hazard_flood_max: Number(Math.max(...flood).toFixed(2)), hazard_flood_level: hazardClass(floodAvg), hazard_flood_area: Number(atRisk(flood).toFixed(1)), hazard_samples: values.length, hazard_soil_name: dominantSoil, hazard_soil_coverage: Number(soilCoverage.toFixed(1)), hazard_slope_score: Number(averageFactor("slope").toFixed(2)), hazard_soil_landslide_score: Number(averageFactor("soil_landslide").toFixed(2)), hazard_soil_flood_score: Number(averageFactor("soil_flood").toFixed(2)), hazard_river_score: Number(averageFactor("river").toFixed(2)), hazard_river_distance: Math.round(averageDistance)
    } });
    onProgress(Math.min(99, Math.round(((index + 1) / totalVillages) * 100)));
    onStage(`Desa ${index + 1}/${totalVillages}: selesai, melanjutkan desa berikutnya...`);
  }
  return turf.featureCollection(output);
}

export default function DashboardAnalysis({ mapTheme = "light" }: { mapTheme?: "light" | "dark" }) {
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [mapDistrict, setMapDistrict] = useState<string | null>(null);
  const [mapVillage, setMapVillage] = useState<string | null>(null);
  const [data, setData] = useState<Record<string, any>>({});
  const [vulnerableRoads, setVulnerableRoads] = useState<any | null>(null);
  const [vulnerableBuildings, setVulnerableBuildings] = useState<any | null>(null);
  const [steepSlopeBuildings, setSteepSlopeBuildings] = useState<any | null>(null);
  const [bnpbWarning, setBnpbWarning] = useState<any | null>(null);
  const [results, setResults] = useState<any[] | null>(null);
  const [hotspotFilter, setHotspotFilter] = useState({ tinggi: true, menengah: true, rendah: true });
  const [ewsRecommendations, setEwsRecommendations] = useState<any[]>([]);
  const [weatherData, setWeatherData] = useState<any>(null);
  const [quakeData, setQuakeData] = useState<any>(null);
  const [gdacsData, setGdacsData] = useState<any[]>([]);
  const [nasaData, setNasaData] = useState<any[]>([]);
  const [nasaLandslides, setNasaLandslides] = useState<any[]>([]);
  const [graceData, setGraceData] = useState<{ date: string; value: number }[]>([]);
  const [rainRisk, setRainRisk] = useState<any | null>(null);
  const [villageStats, setVillageStats] = useState<any | null>(null);
  const [hazardScale, setHazardScale] = useState<any | null>(null);
  const [hazardMode, setHazardMode] = useState<"landslide" | "flood">("landslide");
  const [loading, setLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [failedDataFiles, setFailedDataFiles] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [analysisStage, setAnalysisStage] = useState("Menunggu analisis...");
  const stopRef = useRef(false);
  const activeToolRef = useRef(activeTool);
  const tileUrl =
    mapTheme === "dark"
      ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
      : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  const tileAttribution =
    mapTheme === "dark"
      ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
      : "&copy; OpenStreetMap contributors";

  const hotspotValueById = useMemo(() => {
    const map = new Map<number, number>();
    (results || []).forEach((r: any) => {
      if (typeof r?.id === "number" && typeof r?.val === "number") map.set(r.id, r.val);
    });
    return map;
  }, [results]);

  useEffect(() => {
    activeToolRef.current = activeTool;
  }, [activeTool]);

  useEffect(() => {
    const files = [
      "simtaru/batas_kecamatan.geojson",
      "peta_desa.geojson", 
      ...DISASTER_YEARS.map(year => `bencana-banjarnegara-${year}.normalized.geojson`),
      "tanah-banjarnegara.geojson",  // Soil data clipped to Banjarnegara
      "dem_grid.json",          // DEM for slope scoring
      "sungai.geojson",         // River data for risk calculation
      "jalan.geojson",          // Road data for infrastructure analysis
      "buildings_banjarnegara.geojson",  // Building data for infrastructure analysis
    ];
    let loadedCount = 0;
    const totalFiles = files.length + 1; // +1 for locations API
    
    const checkComplete = () => {
      loadedCount++;
      if (loadedCount >= totalFiles) setIsInitializing(false);
    };
    
    files.forEach(f => {
      if(!data[f]) {
        console.log(`Fetching ${f}...`);
        fetch("/sungai/data/"+f, { cache: "force-cache" })
          .then(r => {
            if (!r.ok) throw new Error(`Failed to fetch ${f}`);
            return r.json();
          })
          .then(d => {
            console.log(`Loaded ${f}: ${d.features?.length || 0} features`);
            setData(p => ({...p, [f]: d}));
            checkComplete();
          })
          .catch(e => {
            console.error(`Error fetching ${f}:`, e.message);
            setFailedDataFiles(p => p.includes(f) ? p : [...p, f]);
            checkComplete();
          });
      } else {
        checkComplete(); // Already loaded
      }
    });
    
    fetchJsonSafe<any[]>("/sungai/api/locations", []).then(d => {
      setData(p => ({ ...p, dynamic: d }));
      checkComplete();
    }).catch(() => {
      setFailedDataFiles(p => p.includes("locations API") ? p : [...p, "locations API"]);
      checkComplete();
    });
  }, []);

  const handleVillageClick = async (feature: any) => {
    if (activeToolRef.current !== "stats") return;
    
    console.log("handleVillageClick called", feature.properties?.Nama_Desa_);
    
    setLoading(true); 
    setProgress(10);
    
    // Add timeout to prevent infinite loading
    const timeoutId = setTimeout(() => {
      console.error("handleVillageClick timeout - forcing stop");
      setLoading(false);
      setProgress(0);
    }, 30000); // 30 second timeout
    
    try {
      // Check if village data is loaded
      const villageGeo = data["peta_desa.geojson"];
      if (!villageGeo) {
        console.warn("peta_desa.geojson not loaded yet");
        alert("Data Peta Desa belum tersedia. Tunggu beberapa saat dan coba lagi.");
        clearTimeout(timeoutId);
        setLoading(false);
        return;
      }

      let lsCount = 0;
      const disasterByType: Record<string, number> = {};
      const disasterByYear: Record<string, number> = {};
      
      // Count disasters per type and per year
      DISASTER_YEARS.forEach(y => {
        const d = data[`bencana-banjarnegara-${y}.normalized.geojson`];
        if (!d) {
          console.warn(`Data bencana tahun ${y} tidak tersedia`);
          return;
        }
        
        console.log(`Processing bencana ${y}: ${d.features?.length || 0} points`);
        
        const pointsInVillage = d.features.filter((p: any) => {
          if (p.geometry.type !== "Point") return false;
          return turf.booleanPointInPolygon(p, feature);
        });
        
        lsCount += pointsInVillage.length;
        disasterByYear[y] = pointsInVillage.length;
        
        // Count by type
        pointsInVillage.forEach((p: any) => {
          const jenis = p.properties?.event_type || "Tidak Terklasifikasi";
          disasterByType[jenis] = (disasterByType[jenis] || 0) + 1;
        });
      });
      
      console.log(`Total disasters found: ${lsCount}`);
      setProgress(40);
      
      const soilFeatures = data["tanah-banjarnegara.geojson"]?.features || data["tanah-jateng.geojson"]?.features || [];
      const villageBbox = turf.bbox(feature);
      const soilSamples: any[] = [turf.centroid(feature)];
      for (let row = 0; row < 6; row++) {
        for (let col = 0; col < 6; col++) {
          const point = turf.point([
            villageBbox[0] + ((col + 0.5) / 6) * (villageBbox[2] - villageBbox[0]),
            villageBbox[1] + ((row + 0.5) / 6) * (villageBbox[3] - villageBbox[1]),
          ]);
          try {
            if (turf.booleanPointInPolygon(point, feature)) soilSamples.push(point);
          } catch { /* ignore malformed village geometry */ }
        }
      }
      const soil = dominantSoilForVillage(feature, { features: soilFeatures }, soilSamples);
      
      setProgress(60);
      
      let riverPercent = 0;
      try {
        const rivers = data["sungai.geojson"];
        if(rivers) {
          const simplifiedRivers = turf.simplify(rivers, {tolerance: 0.005});
          const riverBuffer = turf.buffer(simplifiedRivers, 0.1, {units: 'kilometers'});
          if (riverBuffer) {
            const bufferPolys = turf.flatten(riverBuffer as any).features;
            const villageAreaKm2 = turf.area(feature) / 1_000_000;
            let cellSideKm =
              villageAreaKm2 > 50 ? 0.6 :
              villageAreaKm2 > 10 ? 0.3 :
              villageAreaKm2 > 3 ? 0.2 :
              0.15;

            const bbox = turf.bbox(feature as any);
            let grid = turf.pointGrid(bbox as any, cellSideKm, { units: "kilometers" });
            let inVillage = grid.features.filter((pt: any) => turf.booleanPointInPolygon(pt, feature));

            if (inVillage.length > 3000) {
              cellSideKm *= 1.5;
              grid = turf.pointGrid(bbox as any, cellSideKm, { units: "kilometers" });
              inVillage = grid.features.filter((pt: any) => turf.booleanPointInPolygon(pt, feature));
            }

            if (inVillage.length > 0) {
              const inBufferCount = inVillage.reduce((acc: number, pt: any) => {
                const hit = bufferPolys.some((poly: any) => {
                  if (!poly?.geometry) return false;
                  return turf.booleanPointInPolygon(pt, poly);
                });
                return acc + (hit ? 1 : 0);
              }, 0);

              riverPercent = Math.min(100, Math.round((inBufferCount / inVillage.length) * 100));
            }
          }
        }
      } catch (e) {
        console.warn("Error calculating river risk:", e);
      }
      
      setProgress(100);
      
      const soilInfo = soil ? {
        name: soil.name || "N/A",
        bahanInduk: soil.properties?.BAHAN_INDU || "N/A",
        fisiografi: soil.properties?.FISIOGRAFI || "N/A",
        coverage: soil.coverage,
        source: "tanah-banjarnegara.geojson",
        ...getSoilDangerLevel(soil.name || "N/A")
      } : {
        name: "N/A",
        bahanInduk: "N/A",
        fisiografi: "N/A",
        coverage: 0,
        source: "tanah-banjarnegara.geojson",
        ...getSoilDangerLevel("N/A")
      };
      
      console.log("Village Stats:", {
        name: feature.properties.Nama_Desa_ || "N/A",
        district: feature.properties.Kecamatan || "Banjarnegara",
        totalDisasters: lsCount,
        byType: disasterByType,
        byYear: disasterByYear,
        soil: soilInfo,
        riverRisk: riverPercent
      });
      
      setVillageStats({ 
        name: feature.properties.Nama_Desa_ || "N/A", 
        landslides: lsCount, 
        soil: soilInfo,
        riverRisk: riverPercent, 
        district: feature.properties.Kecamatan || "Banjarnegara",
        byType: disasterByType,
        byYear: disasterByYear
      });
    } catch (error) {
      console.error("Village analysis error", error);
      alert("Gagal menganalisis desa: " + (error instanceof Error ? error.message : "Unknown error"));
    } finally {
      clearTimeout(timeoutId);
      setTimeout(() => setLoading(false), 500);
    }
  };

  const runAnalysis = async (toolId: string) => {
    setLoading(true); setProgress(0); setAnalysisStage("Menyiapkan data analisis..."); stopRef.current = false;
    let allDisasters: any[] = [];
    DISASTER_YEARS.forEach(y => {
      const geojson = data[`bencana-banjarnegara-${y}.normalized.geojson`];
      if (geojson?.features) allDisasters.push(...geojson.features);
    });
    const disasterPoints = turf.featureCollection(allDisasters.filter(f => f.geometry.type === "Point"));

    if (toolId === "hazard_scale") {
      setAnalysisStage("Memeriksa desa, DEM, sungai, dan tanah...");
      const villages = data["peta_desa.geojson"], dem = data["dem_grid.json"], rivers = data["sungai.geojson"], soils = data["tanah-banjarnegara.geojson"] || data["tanah-jateng.geojson"];
      if (!villages || !dem || !rivers || !soils) { alert("Data skala bahaya belum lengkap (desa, DEM, sungai, atau tanah)."); setLoading(false); return; }
      try {
        const selectedVillages = !mapDistrict
          ? villages
          : {
              ...villages,
              features: villages.features.filter((feature: any) => normalizeDistrictName(feature.properties?.Kecamatan) === normalizeDistrictName(districtVillageValue(mapDistrict)) && (!mapVillage || String(feature.properties?.Nama_Desa_ || feature.properties?.NAMA_DESA || "").trim() === mapVillage))
            };
        if (selectedVillages.features.length === 0) {
          alert("Tidak ada desa yang ditemukan pada kecamatan terpilih.");
          setLoading(false);
          return;
        }
        setAnalysisStage(`Mengambil curah hujan historis untuk ${selectedVillages.features.length} desa...`);
        setAnalysisStage("Mengagregasi riwayat bencana per desa dan kecamatan...");
        await new Promise(resolve => setTimeout(resolve, 0));
        const historicalAggregation = buildHistoricalDisasterStats(
          selectedVillages,
          data["simtaru/batas_kecamatan.geojson"],
          allDisasters
        );
        const rainfallByIndex: RainfallRecord[] = [];
        let rainfallPeriod: RainfallPeriod = { startDate: "", endDate: "" };
        const rainfallBatchSize = 25;
        for (let offset = 0; offset < selectedVillages.features.length; offset += rainfallBatchSize) {
          const batch = selectedVillages.features.slice(offset, offset + rainfallBatchSize);
          const centroids = batch.map((feature: any) => turf.centroid(feature));
          const latitudes = centroids.map((point: any) => point.geometry.coordinates[1].toFixed(5)).join(",");
          const longitudes = centroids.map((point: any) => point.geometry.coordinates[0].toFixed(5)).join(",");
          const rainfallResponse = await fetch(`/sungai/api/proxy/rainfall-history?latitude=${latitudes}&longitude=${longitudes}`, { cache: "force-cache" });
          const rainfallPayload = rainfallResponse.ok ? await rainfallResponse.json() : { values: [], startDate: "", endDate: "" };
          rainfallPeriod = { startDate: rainfallPayload.startDate || rainfallPeriod.startDate, endDate: rainfallPayload.endDate || rainfallPeriod.endDate };
          batch.forEach((_feature: any, index: number) => {
            const total = Number.isFinite(rainfallPayload.values?.[index]) ? rainfallPayload.values[index] : null;
            rainfallByIndex[offset + index] = { total, score: rainfallScore(total) };
          });
          setProgress(Math.min(15, Math.round(((offset + batch.length) / selectedVillages.features.length) * 15)));
          setAnalysisStage(`Mengambil curah hujan historis: desa ${Math.min(offset + batch.length, selectedVillages.features.length)}/${selectedVillages.features.length}...`);
        }
        const result = await calculateHazardScale(
          selectedVillages, dem, rivers, soils, rainfallByIndex,
          rainfallPeriod, historicalAggregation.villageStats, historicalAggregation.districtStats,
          setProgress, setAnalysisStage, () => stopRef.current
        );
        setHazardScale(result);
        setProgress(100);
      } catch (error) {
        console.error("Hazard scale analysis error:", error);
        alert("Skala bahaya gagal dihitung. Periksa geometri dan data sumber.");
      }
    }
    else if (toolId === "hotspot") {
      const vGeo = data["peta_desa.geojson"];
      if (!vGeo) { alert("Data Peta Desa belum siap."); setLoading(false); return; }
      const coll = turf.featureCollection(allDisasters);
      let res: any[] = [];
      for(let i=0; i<vGeo.features.length; i++) {
        if(stopRef.current) break;
        const count = turf.pointsWithinPolygon(coll as any, vGeo.features[i]).features.length;
        res.push({ id: vGeo.features[i].properties.OBJECTID, val: count });
        if(i%20===0) {
          setProgress(Math.round((i/vGeo.features.length)*100));
          await new Promise(r=>setTimeout(r,1));
        }
      }
      setResults(res);
    }
    else if (toolId === "infra_vulnerability") {
      const roads = data["jalan.geojson"];
      const buildings = data["buildings_banjarnegara.geojson"];
      const rivers = data["sungai.geojson"];
      if(!roads || !buildings || !rivers) { alert("Data belum lengkap (Jalan/Bangunan/Sungai)."); setLoading(false); return; }

      try {
        console.log("Starting infrastructure analysis...");
        console.log(`Roads: ${roads.features?.length || 0}, Buildings: ${buildings.features?.length || 0}`);
        
        // Simplify rivers lebih agresif untuk speed
        const simplifiedRivers = turf.simplify(rivers, {tolerance: 0.01});
        const riverBuffer = turf.buffer(simplifiedRivers, 0.15, {units:'kilometers'});
        
        // Simplify disaster points cluster
        const dangerZone = turf.buffer(disasterPoints, 0.15, {units:'kilometers'});

        const hazardPolygons = [
          ...(riverBuffer ? turf.flatten(riverBuffer as any).features.slice(0, 100) : []),  // Limit polygons
          ...(dangerZone ? turf.flatten(dangerZone as any).features.slice(0, 200) : [])  // Limit polygons
        ];
        
        console.log(`Hazard polygons: ${hazardPolygons.length}`);

        // OPTIMIZED: Process roads dengan batch lebih besar
        const atRiskRoads = [];
        const roadFeatures = roads.features || [];
        const batchSize = 100;  // Lebih besar untuk speed

        for (let i = 0; i < roadFeatures.length; i += batchSize) {
          if(stopRef.current) break;
          
          const batch = roadFeatures.slice(i, Math.min(i + batchSize, roadFeatures.length));
          
          for (const r of batch) {
            // Quick bounding box check first
            try {
              const isRisk = hazardPolygons.some(poly => {
                if (!poly?.geometry) return false;
                return !turf.booleanDisjoint(r, poly);
              });
              if (isRisk) atRiskRoads.push(r);
            } catch (e) {
              // Skip errors
            }
          }

          const progress = Math.round((i / roadFeatures.length) * 50);
          setProgress(progress);
          
          // Yield to browser untuk UI update
          if (i % 300 === 0) {
            await new Promise(r => setTimeout(r, 10));
          }
        }

        console.log(`At-risk roads found: ${atRiskRoads.length}`);
        setVulnerableRoads(turf.featureCollection(atRiskRoads));

        // OPTIMIZED: Process buildings dengan sample jika terlalu banyak
        const buildingFeatures = buildings.features || [];
        const maxBuildings = Math.min(buildingFeatures.length, 300);  // Limit untuk performa
        const atRiskBuildings = [];
        
        // Sample buildings secara merata
        const step = Math.max(1, Math.floor(buildingFeatures.length / maxBuildings));
        const sampledBuildings = buildingFeatures.filter((_building: typeof buildingFeatures[number], idx: number) => idx % step === 0).slice(0, maxBuildings);
        
        console.log(`Processing ${sampledBuildings.length} buildings (sampled from ${buildingFeatures.length})`);

        for (let i = 0; i < sampledBuildings.length; i += batchSize) {
          if(stopRef.current) break;
          
          const batch = sampledBuildings.slice(i, Math.min(i + batchSize, sampledBuildings.length));
          
          for (const b of batch) {
            try {
              const isRisk = hazardPolygons.some(poly => {
                if (!poly?.geometry) return false;
                return !turf.booleanDisjoint(b, poly);
              });
              if (isRisk) atRiskBuildings.push(b);
            } catch (e) {
              // Skip errors
            }
          }

          const progress = 50 + Math.round((i / sampledBuildings.length) * 50);
          setProgress(progress);
          
          if (i % 300 === 0) {
            await new Promise(r => setTimeout(r, 10));
          }
        }

        console.log(`At-risk buildings found: ${atRiskBuildings.length}`);
        setVulnerableBuildings(turf.featureCollection(atRiskBuildings));
        setProgress(100);
      } catch (e) {
        console.error("Infrastructure analysis error:", e);
        alert("Terjadi kesalahan analisis infrastruktur.");
      }
    }
    else if (toolId === "landslide_risk") {
      try {
        // NASA may return Java/Indonesia fallback records when no local record exists.
        // Only local Banjarnegara points are valid evidence for this district score.
        const nasaJson = await fetchJsonSafe<any[]>("/sungai/api/proxy/external?service=nasa_landslide", []);
        const boundaryFeatures = data["peta_desa.geojson"]?.features || [];
        const localNasa = (Array.isArray(nasaJson) ? nasaJson : []).filter((item: any) => {
          const lat = Number(item?.latitude);
          const lng = Number(item?.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
          const point = turf.point([lng, lat]);
          return boundaryFeatures.some((village: any) => {
            try { return village?.geometry && turf.booleanPointInPolygon(point, village); } catch { return false; }
          });
        });
        // Historical NASA catalog points are a proxy for observed occurrence, not a calibrated probability.
        const nasaScore = Math.min(100, localNasa.length * 20);
        setNasaLandslides(localNasa);
        setProgress(30);

        const weatherJson = await fetchJsonSafe<any>(
          "https://api.open-meteo.com/v1/forecast?latitude=-7.36&longitude=109.68&daily=precipitation_sum,rain_sum&timezone=Asia%2FJakarta&forecast_days=7",
          { daily: { precipitation_sum: [], rain_sum: [] } }
        );
        const rainfall = Array.isArray(weatherJson?.daily?.precipitation_sum) && weatherJson.daily.precipitation_sum.length > 0
          ? weatherJson.daily.precipitation_sum
          : (weatherJson?.daily?.rain_sum || []);
        const rainValues = rainfall.map((value: any) => Number(value) || 0);
        const accumulatedRain = rainValues.reduce((sum: number, value: number) => sum + value, 0);
        const maxRain = rainValues.length ? Math.max(...rainValues) : 0;
        // 7-day accumulation: <50 mm low, 50-150 mm moderate, >=250 mm very high.
        const rainScore = Math.round(Math.min(100, Math.max(0, (accumulatedRain - 50) * 100 / 200)));
        setProgress(60);

        const soilFeatures = (data["tanah-banjarnegara.geojson"]?.features || data["tanah-jateng.geojson"]?.features || []);
        const soilPoint = turf.point([109.68, -7.36]);
        const soilFeature = soilFeatures.find((feature: any) => {
          try { return feature?.geometry && turf.booleanPointInPolygon(soilPoint, feature); } catch { return false; }
        });
        const soilName = String(soilFeature?.properties?.MACAM_TANA || soilFeature?.properties?.JENIS_TANAH || soilFeature?.properties?.jenis_tanah || soilFeature?.properties?.NAMOBJ || "");
        const soilDanger = getSoilDangerLevel(soilName);
        const soilScore = soilDanger.level === "TINGGI" ? 85 : soilDanger.level === "SEDANG" ? 55 : soilDanger.level === "RENDAH" ? 25 : 50;
        const score = Math.round((nasaScore * 0.4) + (rainScore * 0.35) + (soilScore * 0.25));
        const status = score >= 75 ? "SANGAT TINGGI" : score >= 50 ? "TINGGI" : score >= 25 ? "SEDANG" : "RENDAH";
        const color = score >= 75 ? "#991b1b" : score >= 50 ? "#ef4444" : score >= 25 ? "#f59e0b" : "#10b981";
        setRainRisk({ rain: maxRain, status, color, score, nasaCount: localNasa.length, nasaScore, rainScore, soilScore, soilName: soilName || "Tidak tersedia", soilLevel: soilDanger.level });
        setProgress(100);
      } catch (e) {
        console.error("Landslide risk analysis error:", e);
        setRainRisk(null);
        alert("Data analisis risiko longsor tidak dapat dihitung.");
      }
    }
    else if (toolId === "bnpb_warning") {
      const today = new Date().toISOString().slice(0, 10);
      const payload = await fetchJsonSafe<any>(`/sungai/api/proxy/bnpb-warning?period=harian&date=${today}`, null);
      const regions = payload?.data?.regions;
      const warnings: any[] = [];
      if (regions && typeof regions === "object") {
        Object.entries(regions).forEach(([level, entries]) => {
          if (!Array.isArray(entries)) return;
          entries.forEach((entry: any) => {
            const regency = String(entry?.regency_name || entry?.kabupaten || "").toLowerCase();
            if (!regency.includes("banjarnegara")) return;
            warnings.push({
              ...entry,
              level: String(level).toUpperCase(),
              district: entry?.district_name || entry?.kecamatan_name || entry?.district || "Wilayah Banjarnegara",
            });
          });
        });
      }
      setBnpbWarning({ date: today, warnings });
      setProgress(100);
    }
    else if (toolId === "nasa_fire") {
      const nasaJson = await fetchJsonSafe<any[]>("/sungai/api/proxy/external?service=nasa", []);
      setNasaData(nasaJson); setProgress(100);
    }
    else if (toolId === "groundwater") {
      try {
        const bbox = "109.3,-7.6,110.0,-7.1";
        const json = await fetchJsonSafe<any>("/sungai/api/groundwater/grace?bbox="+bbox, { items: [] });
        const arr = Array.isArray(json?.items) ? json.items : [];
        setGraceData(arr.map((x: any) => ({ date: String(x.date), value: Number(x.value) })));
        setProgress(100);
      } catch { setGraceData([]); }
    }
    else if (toolId === "earthquake") {
      try {
        console.log("Fetching BMKG earthquake data...");
        // Try direct BMKG API (might have CORS issues)
        const res = await fetch("https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json");
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        console.log("BMKG earthquake data:", json.Infogempa?.gempa);
        setQuakeData(json.Infogempa?.gempa);
        setProgress(100);
      } catch (e: any) {
        console.error("BMKG API error:", e.message);
        // Try CORS proxy as fallback
        try {
          console.log("Trying CORS proxy...");
          const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent("https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json")}`;
          const res = await fetch(proxyUrl);
          const json = await res.json();
          console.log("BMKG earthquake data (via proxy):", json.Infogempa?.gempa);
          setQuakeData(json.Infogempa?.gempa);
          setProgress(100);
        } catch (e2: any) {
          console.error("Fallback also failed:", e2.message);
          alert("Gagal mengambil data gempa BMKG. Coba lagi nanti.");
          setLoading(false);
          return;
        }
      }
    }
    else if (toolId === "weather_risk") {
      const villages = data["peta_desa.geojson"]?.features || [];
      const locations = villages.map((village: any, index: number) => {
        const centroid = turf.centroid(village);
        const [lon, lat] = centroid.geometry.coordinates;
        const properties = village.properties || {};
        return {
          id: String(properties.OBJECTID ?? properties.objectid ?? index),
          lat,
          lon,
          name: String(properties.Nama_Desa_ || properties.NAMA_DESA || properties.nama_desa || `Desa ${index + 1}`),
          district: String(properties.Kecamatan || properties.KECAMATAN || properties.kecamatan || "Tidak diketahui"),
        };
      }).filter((location: any) => Number.isFinite(location.lat) && Number.isFinite(location.lon));
      
      const allResults: any[] = [];
      for (let start = 0; start < locations.length; start += 25) {
        const batch = locations.slice(start, start + 25);
        const params = new URLSearchParams({
          latitude: batch.map((location: any) => location.lat).join(","),
          longitude: batch.map((location: any) => location.lon).join(","),
        });
        try {
          const response = await fetch(`/sungai/api/proxy/rainfall-forecast?${params.toString()}`);
          const payload = response.ok ? await response.json() : { values: [] };
          const values = Array.isArray(payload.values) ? payload.values : [];
          batch.forEach((location: any, index: number) => {
            const daily = values[index] || null;
            allResults.push({ ...location, data: daily, error: daily ? null : "Data tidak tersedia" });
          });
        } catch {
          batch.forEach((location: any) => allResults.push({ ...location, data: null, error: "Gagal mengambil data" }));
        }
        setProgress(Math.min(99, Math.round(((start + batch.length) / Math.max(locations.length, 1)) * 100)));
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      

      setWeatherData(allResults);
      setProgress(100);
    }
    else if (toolId === "slope_vulnerability") {
      const [dem, buildings] = await Promise.all([
        fetchJsonSafe<any>("/sungai/data/dem_grid.json", null),
        fetchJsonSafe<any>("/sungai/data/buildings-banjarnegara-clipped.geojson", null),
      ]);

      if (!dem?.grid || !dem?.bounds || !buildings?.features) {
        alert("Data DEM atau bangunan Banjarnegara belum tersedia.");
        setLoading(false);
        return;
      }

      const [minLon, minLat, maxLon, maxLat] = dem.bounds as number[];
      const rows = Number(dem.rows);
      const cols = Number(dem.cols);
      const grid = dem.grid as number[][];
      const nodata = Number(dem.nodata);
      const lonStep = (maxLon - minLon) / Math.max(cols - 1, 1);
      const latStep = (maxLat - minLat) / Math.max(rows - 1, 1);
      const threshold = 40;

      const sampleSlopeDegrees = (lon: number, lat: number): number | null => {
        if (!Number.isFinite(lon) || !Number.isFinite(lat) || lon < minLon || lon > maxLon || lat < minLat || lat > maxLat) {
          return null;
        }

        const col = Math.round((lon - minLon) / lonStep);
        const row = Math.round((maxLat - lat) / latStep);
        if (row < 1 || row >= rows - 1 || col < 1 || col >= cols - 1) return null;

        const z = (r: number, c: number) => Number(grid[r]?.[c]);
        const neighborhood = [
          z(row - 1, col - 1), z(row - 1, col), z(row - 1, col + 1),
          z(row, col - 1), z(row, col), z(row, col + 1),
          z(row + 1, col - 1), z(row + 1, col), z(row + 1, col + 1),
        ];
        if (neighborhood.some(value => !Number.isFinite(value) || value === nodata)) return null;

        const [z00, z01, z02, z10, , z12, z20, z21, z22] = neighborhood;
        const latitudeMeters = 110540;
        const longitudeMeters = 111320 * Math.cos((lat * Math.PI) / 180);
        const cellWidthMeters = Math.abs(lonStep * longitudeMeters);
        const cellHeightMeters = Math.abs(latStep * latitudeMeters);
        if (cellWidthMeters === 0 || cellHeightMeters === 0) return null;

        const dzdx = ((z02 + 2 * z12 + z22) - (z00 + 2 * z10 + z20)) / (8 * cellWidthMeters);
        const dzdy = ((z20 + 2 * z21 + z22) - (z00 + 2 * z01 + z02)) / (8 * cellHeightMeters);
        return Math.atan(Math.sqrt(dzdx * dzdx + dzdy * dzdy)) * (180 / Math.PI);
      };

      const slopeFeatures: any[] = [];
      const buildingFeatures = buildings.features as any[];
      const batchSize = 750;

      for (let i = 0; i < buildingFeatures.length; i += batchSize) {
        if (stopRef.current) break;
        const batchEnd = Math.min(i + batchSize, buildingFeatures.length);
        for (let j = i; j < batchEnd; j++) {
          const building = buildingFeatures[j];
          if (!building?.geometry) continue;
          try {
            const center = turf.centroid(building as any);
            const [lon, lat] = center.geometry.coordinates as [number, number];
            const slopeDegrees = sampleSlopeDegrees(lon, lat);
            if (slopeDegrees !== null && slopeDegrees > threshold) {
              slopeFeatures.push({
                ...building,
                properties: { ...building.properties, slope_degrees: Number(slopeDegrees.toFixed(2)) },
              });
            }
          } catch {
            // Ignore malformed geometries and continue processing the dataset.
          }
        }
        setProgress(Math.round((batchEnd / buildingFeatures.length) * 100));
        await new Promise(resolve => setTimeout(resolve, 0));
      }

      if (!stopRef.current) {
        setSteepSlopeBuildings(turf.featureCollection(slopeFeatures));
        setProgress(100);
      }
    }
    
    setLoading(false);
  };

  return (
    <div className="flex h-full w-full absolute inset-0 bg-slate-50 font-sans overflow-hidden">
      {isInitializing ? (
        <div className="flex items-center justify-center h-full w-full">
          <div className="text-center space-y-4">
            <Loader2 className="w-12 h-12 animate-spin text-red-600 mx-auto" />
            <p className="text-sm font-black text-slate-700 uppercase tracking-widest">Memuat Data Spasial...</p>
            <p className="text-[10px] text-slate-400">Mohon tunggu sebentar</p>
          </div>
        </div>
      ) : (
        <>
      <aside className="w-80 bg-white border-r flex flex-col shadow-2xl z-20 h-full overflow-hidden">
        <div className="p-6 bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-2 mb-1">
            <BrainCircuit className="w-5 h-5 text-red-500" />
            <h2 className="font-black text-lg tracking-tighter uppercase font-mono">Analytics</h2>
          </div>
          <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest leading-none">Intelligence Suite</p>
        </div>

        <div className="flex-1 overflow-y-auto p-4 min-h-0 space-y-3 scrollbar-thin">
          {failedDataFiles.length > 0 && (
            <div className="p-3 rounded-md border border-amber-200 bg-amber-50 text-amber-900">
              <p className="text-[9px] font-black uppercase">Data parsial</p>
              <p className="text-[10px] mt-1 leading-snug">Sebagian sumber tidak dapat dimuat. Hasil analisis tidak mencakup: {failedDataFiles.join(", ")}</p>
            </div>
          )}
          {data["simtaru/batas_kecamatan.geojson"] && data["peta_desa.geojson"] && (
            <div className="space-y-2 border-b border-slate-200 pb-4">
              <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Navigasi Wilayah</p>
              <select
                aria-label="Pilih kecamatan"
                value={mapDistrict || ""}
                onChange={(event) => { setMapDistrict(event.target.value || null); setMapVillage(null); setHazardScale(null); }}
                className="w-full border border-slate-300 bg-white px-3 py-2 text-[10px] font-bold text-slate-800 focus:border-slate-600 focus:outline-none"
              >
                <option value="">Semua Kecamatan</option>
                {data["simtaru/batas_kecamatan.geojson"].features.map((feature: any) => {
                  const district = String(feature.properties?.kecamatan || "").trim();
                  return <option key={district} value={district}>{district}</option>;
                })}
              </select>
              <select
                aria-label="Pilih desa"
                value={mapVillage || ""}
                disabled={!mapDistrict}
                onChange={(event) => { setMapVillage(event.target.value || null); setHazardScale(null); }}
                className="w-full border border-slate-300 bg-white px-3 py-2 text-[10px] font-bold text-slate-800 disabled:bg-slate-100 disabled:text-slate-400 focus:border-slate-600 focus:outline-none"
              >
                <option value="">{mapDistrict ? "Semua Desa" : "Pilih kecamatan terlebih dahulu"}</option>
                {mapDistrict && data["peta_desa.geojson"].features
                  .filter((feature: any) => normalizeDistrictName(feature.properties?.Kecamatan) === normalizeDistrictName(districtVillageValue(mapDistrict)))
                  .map((feature: any) => {
                    const village = String(feature.properties?.Nama_Desa_ || feature.properties?.NAMA_DESA || "").trim();
                    return <option key={String(feature.properties?.OBJECTID || village)} value={village}>{village}</option>;
                  })}
              </select>
              {mapDistrict && <button type="button" onClick={() => { setMapDistrict(null); setMapVillage(null); setHazardScale(null); }} className="w-full border border-slate-300 bg-slate-50 px-3 py-1.5 text-[9px] font-black uppercase text-slate-600 hover:bg-slate-100">Tampilkan semua kecamatan</button>}
            </div>
          )}
          {!activeTool ? (
            <div className="space-y-2">
              <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4">Pilih Instrumen</h4>
              {TOOLS.map(t => (
                <button key={t.id} onClick={()=>{setActiveTool(t.id); setResults(null); setVulnerableRoads(null); setVulnerableBuildings(null); setSteepSlopeBuildings(null); setBnpbWarning(null); setVillageStats(null); setNasaData([]); setNasaLandslides([]); setRainRisk(null); setWeatherData(null); setQuakeData(null);}} className="w-full text-left p-4 border-2 border-slate-50 rounded-md hover:border-red-500 hover:bg-red-50 transition-all group">
                  <div className="flex items-center gap-3 font-black text-xs uppercase text-slate-700 group-hover:text-red-700">
                    <i className={`fa-solid ${t.icon} text-lg w-6 text-center`}></i> 
                    <div><p className="leading-none">{t.title}</p><span className="text-[7px] bg-red-100 text-red-600 px-1.5 py-0.5 rounded-full mt-1 inline-block font-bold">{t.type}</span></div>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2 leading-snug">{t.desc}</p>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-5 animate-in slide-in-from-right-4 pb-10">
              <button onClick={()=>{setActiveTool(null); setVillageStats(null); setResults(null); setVulnerableRoads(null); setVulnerableBuildings(null); setSteepSlopeBuildings(null); setBnpbWarning(null); setWeatherData(null); setQuakeData(null); setNasaData([]); setNasaLandslides([]); setRainRisk(null);}} className="text-[9px] font-black text-slate-400 uppercase flex items-center gap-1 hover:text-red-600 transition-colors">← Kembali ke Menu</button>
              
              <div className="p-4 bg-red-50 rounded-md border border-red-100">
                <h3 className="font-black text-red-900 uppercase text-xs mb-1">{(TOOLS.find((t: any)=>t.id===activeTool) as any).title}</h3>
                <p className="text-[10px] text-red-700 italic">{(TOOLS.find((t: any)=>t.id===activeTool) as any).desc}</p>
              </div>

              {activeTool === "stats" && (
                <div className="p-4 bg-slate-50 rounded-md border border-slate-200 space-y-2">
                  <p className="text-[9px] font-black text-slate-700 uppercase tracking-widest">Cara Penggunaan</p>
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-600 leading-snug">
                      1) Klik area/poligon desa di peta untuk menampilkan profil risiko.
                    </p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      2) Data ringkas akan muncul di sidebar (jumlah bencana historis, risiko bantaran sungai, jenis tanah).
                    </p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      3) Klik desa lain untuk membandingkan, atau kembali ke menu untuk memilih analisis lain.
                    </p>
                  </div>
                </div>
              )}

              {activeTool === "infra_vulnerability" && (
                <div className="p-4 bg-slate-50 rounded-md border border-slate-200 space-y-2">
                  <p className="text-[9px] font-black text-slate-700 uppercase tracking-widest">Cara Penggunaan</p>
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-600 leading-snug">
                      1) Klik tombol "Jalankan Analisis" di bawah.
                    </p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      2) Sistem akan menganalisis jalan dan bangunan yang berada di zona bahaya (dekat sungai & area bencana).
                    </p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      3) Hasil akan ditampilkan di peta dengan warna merah untuk infrastruktur berisiko.
                    </p>
                  </div>
                  <div className="mt-3 p-2 bg-amber-50 border border-amber-200 rounded-sm">
                    <p className="text-[9px] text-amber-800 font-bold">⚠️ Catatan: Membutuhkan waktu 10-30 detik tergantung ukuran data.</p>
                  </div>
                </div>
              )}

              {activeTool === "weather_risk" && (
                <div className="p-4 bg-slate-50 rounded-md border border-slate-200 space-y-2">
                  <p className="text-[9px] font-black text-slate-700 uppercase tracking-widest">Cara Penggunaan</p>
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-600 leading-snug">
                      1) Klik tombol "Jalankan Analisis" di bawah.
                    </p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      2) Peta akan menampilkan angka curah hujan (mm) untuk 8 lokasi di Banjarnegara.
                    </p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      3) Lingkaran menunjukkan area dengan tingkat hujan yang sama.
                    </p>
                  </div>
                  <div className="mt-3 p-2 bg-blue-50 border border-blue-200 rounded-sm space-y-1">
                    <p className="text-[9px] text-blue-800 font-bold">Keterangan Warna:</p>
                    <div className="flex items-center gap-2 text-[8px] text-slate-700 font-bold">
                      <div className="w-2 h-2 rounded-full bg-green-500"></div>
                      <span>≤ 5mm (Rendah)</span>
                    </div>
                    <div className="flex items-center gap-2 text-[8px] text-slate-700 font-bold">
                      <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                      <span>5-20mm (Sedang)</span>
                    </div>
                    <div className="flex items-center gap-2 text-[8px] text-slate-700 font-bold">
                      <div className="w-2 h-2 rounded-full bg-yellow-500"></div>
                      <span>20-50mm (Tinggi)</span>
                    </div>
                    <div className="flex items-center gap-2 text-[8px] text-slate-700 font-bold">
                      <div className="w-2 h-2 rounded-full bg-red-500"></div>
                      <span>&gt; 50mm (Bahaya)</span>
                    </div>
                  </div>
                </div>
              )}

              {activeTool === "earthquake" && (
                <div className="p-4 bg-slate-50 rounded-md border border-slate-200 space-y-2">
                  <p className="text-[9px] font-black text-slate-700 uppercase tracking-widest">Cara Penggunaan</p>
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-600 leading-snug">
                      1) Klik tombol "Jalankan Analisis" di bawah.
                    </p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      2) Peta akan menampilkan lokasi gempa terkini dari BMKG.
                    </p>
                    <p className="text-[10px] text-slate-600 leading-snug">
                      3) Klik marker untuk melihat detail gempa (magnitude, kedalaman, wilayah).
                    </p>
                  </div>
                  <div className="mt-3 p-2 bg-amber-50 border border-amber-200 rounded-sm">
                    <p className="text-[9px] text-amber-800 font-bold">📡 Sumber: BMKG (Badan Meteorologi dan Geofisika)</p>
                  </div>
                </div>
              )}

              {activeTool === "groundwater" && (
                <div className="p-4 bg-white rounded-md border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[9px] font-black text-slate-700 uppercase tracking-widest">GRACE‑FO Air Tanah (Banjarnegara)</p>
                    <span className="text-[9px] font-bold text-slate-400 uppercase">Bulanan</span>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-md border border-slate-100">
                    {graceData.length > 1 ? (
                      <svg width="100%" height="120" viewBox="0 0 320 120" preserveAspectRatio="none">
                        {(() => {
                          const values = graceData.map(d => d.value);
                          let min = Math.min(...values), max = Math.max(...values);
                          if (min === max) { min -= 1; max += 1; }
                          const pad = 8;
                          const H = 120, W = 320, usable = H - pad * 2;
                          const pts = graceData.map((d, i) => {
                            const x = (i / (graceData.length - 1)) * W;
                            const y = (H - pad) - ((d.value - min) / (max - min)) * usable;
                            return `${x},${y}`;
                          }).join(" ");
                          return (
                            <>
                              <polyline fill="none" stroke="#0ea5e9" strokeWidth="2" points={pts} />
                              <path d={`M ${pts} L ${W},${H} L 0,${H} Z`} fill="#0ea5e9" fillOpacity="0.08" />
                            </>
                          );
                        })()}
                      </svg>
                    ) : (
                      <div className="text-[10px] text-slate-500 font-bold">Data belum tersedia</div>
                    )}
                  </div>
                  {graceData.length > 0 && (
                    <div className="flex items-center justify-between text-[10px] text-slate-600">
                      <span>Terbaru: {graceData[graceData.length-1].date}</span>
                      <span>Nilai: {graceData[graceData.length-1].value.toFixed(2)}</span>
                    </div>
                  )}
                  <p className="text-[9px] text-slate-400 font-bold uppercase">Sumber: GRACE/GRACE‑FO Mascon (indikator regional)</p>
                </div>
              )}

              {activeTool === "hotspot" && results && (
                <div className="p-4 bg-white rounded-md border border-slate-200 space-y-3">
                  <p className="text-[9px] font-black text-slate-700 uppercase tracking-widest">Filter Tingkat</p>
                  <label className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={hotspotFilter.tinggi}
                        onChange={(e) => setHotspotFilter((p) => ({ ...p, tinggi: e.target.checked }))}
                      />
                      <span className="text-[10px] font-bold text-slate-700">Tinggi</span>
                    </div>
                    <span className="text-[9px] font-black text-slate-500">{"> 10"}</span>
                  </label>
                  <label className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={hotspotFilter.menengah}
                        onChange={(e) => setHotspotFilter((p) => ({ ...p, menengah: e.target.checked }))}
                      />
                      <span className="text-[10px] font-bold text-slate-700">Menengah</span>
                    </div>
                    <span className="text-[9px] font-black text-slate-500">{"6 - 10"}</span>
                  </label>
                  <label className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={hotspotFilter.rendah}
                        onChange={(e) => setHotspotFilter((p) => ({ ...p, rendah: e.target.checked }))}
                      />
                      <span className="text-[10px] font-bold text-slate-700">Rendah</span>
                    </div>
                    <span className="text-[9px] font-black text-slate-500">{"0 - 5"}</span>
                  </label>
                </div>
              )}

              {activeTool === "hazard_scale" && hazardScale && (
                <div className="space-y-4 animate-in zoom-in-95">
                  <div className="p-5 bg-slate-900 text-white rounded-md border-t-4 border-amber-500 shadow-xl space-y-4">
                    <div className="flex justify-between items-start border-b border-white/10 pb-3"><div><h4 className="font-black uppercase text-sm">Skala Bahaya Desa</h4><p className="text-[9px] text-slate-400 font-bold uppercase mt-1">Weighted overlay fisik</p></div><Layers className="w-5 h-5 text-amber-400" /></div>
                    <div className="space-y-1 border border-white/10 bg-white/5 p-3">
                      <p className="text-[8px] font-black uppercase text-slate-400">Wilayah yang dianalisis</p>
                      <p className="text-[10px] font-black text-white">{mapVillage ? `${mapVillage}, ${mapDistrict}` : mapDistrict || "Semua Kecamatan"}</p>
                      <p className="text-[8px] text-slate-400">Gunakan dropdown Navigasi Wilayah di atas untuk mengganti kecamatan atau desa.</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button onClick={() => setHazardMode("landslide")} className={`p-2 rounded-sm text-[9px] font-black uppercase ${hazardMode === "landslide" ? "bg-amber-500 text-white" : "bg-white/10 text-slate-300"}`}>Longsor</button>
                      <button onClick={() => setHazardMode("flood")} className={`p-2 rounded-sm text-[9px] font-black uppercase ${hazardMode === "flood" ? "bg-blue-500 text-white" : "bg-white/10 text-slate-300"}`}>Banjir</button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(["hazard_landslide_level", "hazard_flood_level"] as const).map((key) => { const label = key.includes("landslide") ? "Longsor" : "Banjir"; const count = hazardScale.features.filter((f: any) => f.properties[key] === "Tinggi").length; return <div key={key} className="bg-white/5 rounded-md p-3"><p className="text-[8px] opacity-50 uppercase font-black">{label} tinggi</p><p className="text-2xl font-black" style={{ color: hazardColor("Tinggi") }}>{count}</p><p className="text-[9px] text-slate-400">desa</p></div>; })}
                    </div>
                    <div className="bg-white/5 rounded-md p-3 space-y-2"><p className="text-[8px] opacity-50 uppercase font-black">Bobot model</p><p className="text-[9px] font-bold">Longsor: lereng 50% · tanah 30% · sungai 20%</p><p className="text-[9px] font-bold">Banjir: sungai 60% · lereng 20% · tanah 20%</p></div>
                    <div className="bg-white/5 rounded-md p-3 space-y-2"><p className="text-[8px] opacity-50 uppercase font-black">Peringkat desa</p>{hazardScale.features.slice().sort((a: any, b: any) => b.properties.hazard_landslide_avg - a.properties.hazard_landslide_avg).slice(0, 6).map((feature: any) => <div key={feature.properties.OBJECTID || feature.properties.Nama_Desa_} className="flex items-center justify-between text-[10px]"><span className="font-bold truncate pr-2">{feature.properties.Nama_Desa_ || feature.properties.NAMA_DESA || "Desa"}</span><span className="font-black" style={{ color: hazardColor(feature.properties.hazard_landslide_level) }}>{feature.properties.hazard_landslide_avg} · {feature.properties.hazard_landslide_level}</span></div>)}</div>
                    <div className="bg-white/5 rounded-sm p-3 space-y-1"><p className="text-[8px] opacity-50 uppercase font-black">Validasi layer tanah</p><p className="text-[9px] font-bold">Sumber: Jenis Tanah (Banjarnegara)</p><p className="text-[8px] text-slate-400">Skor tanah memakai polygon `MACAM_TANA`; nama komposit seperti Mediteran-Litosol diuraikan per komponennya.</p></div>
                    <p className="text-[8px] text-slate-400">Indeks bahaya fisik, bukan indeks risiko penduduk. Klik polygon desa untuk detail skor.</p>
                  </div>
                </div>
              )}

              {activeTool === "stats" && villageStats && (
                <div className="space-y-4 animate-in zoom-in-95">
                  <div className="p-5 bg-slate-900 text-white rounded-md border-t-4 border-red-500 shadow-xl space-y-4">
                    <div className="flex justify-between items-start border-b border-white/10 pb-3"><div><h4 className="font-black uppercase text-sm leading-tight">Desa {villageStats.name}</h4><p className="text-[9px] text-slate-400 font-bold uppercase mt-1">{villageStats.district}</p></div><ShieldAlert className="w-5 h-5 text-red-500" /></div>

                    {/* Total Bencana */}
                    <div className="bg-white/5 p-3 rounded-md flex items-center gap-4">
                      <div className="w-10 h-10 bg-red-500/20 rounded-sm flex items-center justify-center text-red-500 font-black">{villageStats.landslides}</div>
                      <div>
                        <p className="text-[8px] opacity-50 uppercase font-black">Total Bencana</p>
                        <p className="text-[10px] font-bold">Terdata historis (2021-2025)</p>
                      </div>
                    </div>

                    {/* Breakdown per Jenis Bencana */}
                    {villageStats.byType && Object.keys(villageStats.byType).length > 0 && (
                      <div className="bg-white/5 p-3 rounded-md space-y-2">
                        <p className="text-[8px] opacity-50 uppercase font-black">Bencana per Jenis</p>
                        <div className="space-y-1">
                          {Object.entries(villageStats.byType)
                            .sort((a: any, b: any) => b[1] - a[1])
                            .map(([type, count]) => {
                              const config = DISASTER_MAP[type] || { color: "#6b7280", icon: "fa-circle-exclamation" };
                              return (
                                <div key={type} className="flex items-center justify-between text-[10px]">
                                  <div className="flex items-center gap-2">
                                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: config.color }}></div>
                                    <i className={`fa-solid ${config.icon} text-[8px]`} style={{ color: config.color }}></i>
                                    <span className="font-bold">{type}</span>
                                  </div>
                                  <span className="font-black" style={{ color: config.color }}>{String(count)}</span>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {/* Breakdown per Tahun */}
                    {villageStats.byYear && Object.keys(villageStats.byYear).length > 0 && (
                      <div className="bg-white/5 p-3 rounded-md space-y-2">
                        <p className="text-[8px] opacity-50 uppercase font-black">Bencana per Tahun</p>
                        <div className="flex gap-2">
                          {Object.entries(villageStats.byYear).map(([year, count]) => (
                            <div key={year} className="flex-1 bg-white/5 rounded-sm p-2 text-center">
                              <p className="text-[8px] opacity-50 uppercase font-black">{year}</p>
                              <p className="text-lg font-black">{count as number}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Risiko Bantaran Sungai */}
                    <div className="bg-white/5 p-3 rounded-md flex items-center gap-4">
                      <div className="w-10 h-10 bg-blue-500/20 rounded-sm flex items-center justify-center text-blue-500"><Droplets className="w-5 h-5" /></div>
                      <div>
                        <p className="text-[8px] opacity-50 uppercase font-black">Risiko Bantaran</p>
                        <p className="text-sm font-black text-blue-400">{villageStats.riverRisk}% Wilayah</p>
                      </div>
                    </div>

                    {/* Jenis Tanah */}
                    <div className="bg-white/5 p-3 rounded-md space-y-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-amber-500/20 rounded-sm flex items-center justify-center text-amber-500"><MapIcon className="w-5 h-5" /></div>
                        <div className="flex-1">
                          <p className="text-[8px] opacity-50 uppercase font-black">Jenis Tanah</p>
                          <p className="text-[10px] font-bold leading-tight">{villageStats.soil?.name || "N/A"}</p>
                          <p className="text-[8px] text-amber-300 mt-1">Cakupan sampel: {villageStats.soil?.coverage || 0}% · Sumber: Tanah Banjarnegara</p>
                        </div>
                      </div>
                      
                      {/* Danger Level Badge */}
                      {villageStats.soil?.level && villageStats.soil.level !== "N/A" && (
                        <div className="flex items-center justify-between px-3 py-2 bg-white/5 rounded-sm">
                          <div className="flex items-center gap-2">
                            <i className={`fa-solid ${villageStats.soil.icon} text-[10px]`} style={{ color: villageStats.soil.color }}></i>
                            <span className="text-[8px] opacity-50 uppercase font-black">Level Bahaya</span>
                          </div>
                          <span 
                            className="text-[9px] font-black px-2 py-0.5 rounded-full"
                            style={{ 
                              backgroundColor: villageStats.soil.color + "33",
                              color: villageStats.soil.color 
                            }}
                          >
                            {villageStats.soil.level}
                          </span>
                        </div>
                      )}
                      
                      {/* Risiko Description */}
                      {villageStats.soil?.risk && (
                        <div className="px-3 py-2 bg-white/5 rounded-sm">
                          <p className="text-[9px] text-white/70 font-bold">{villageStats.soil.risk}</p>
                        </div>
                      )}
                      
                      {/* Bahan Induk & Fisiografi */}
                      {villageStats.soil?.bahanInduk && villageStats.soil.bahanInduk !== "N/A" && (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="px-3 py-2 bg-white/5 rounded-sm">
                            <p className="text-[7px] opacity-50 uppercase font-black">Bahan Induk</p>
                            <p className="text-[9px] text-white font-bold">{villageStats.soil.bahanInduk}</p>
                          </div>
                          <div className="px-3 py-2 bg-white/5 rounded-sm">
                            <p className="text-[7px] opacity-50 uppercase font-black">Fisiografi</p>
                            <p className="text-[9px] text-white font-bold">{villageStats.soil.fisiografi}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTool === "bnpb_warning" && bnpbWarning && (
                <div className="space-y-4 animate-in zoom-in-95">
                  <div className="p-5 bg-slate-900 text-white rounded-md border-t-4 border-amber-500 shadow-xl space-y-4">
                    <div className="flex justify-between items-start border-b border-white/10 pb-3">
                      <div>
                        <h4 className="font-black uppercase text-sm leading-tight">Peringatan Dini BNPB</h4>
                        <p className="text-[9px] text-slate-400 font-bold uppercase mt-1">BMKG · Banjarnegara · {bnpbWarning.date}</p>
                      </div>
                      <AlertTriangle className="w-5 h-5 text-amber-500" />
                    </div>
                    <div className="bg-white/5 p-3 rounded-md flex items-center gap-4">
                      <div className="w-10 h-10 bg-amber-500/20 rounded-sm flex items-center justify-center text-amber-400 font-black">{bnpbWarning.warnings.length}</div>
                      <div>
                        <p className="text-[8px] opacity-50 uppercase font-black">Wilayah Dengan Peringatan</p>
                        <p className="text-[10px] font-bold">Data periode harian</p>
                      </div>
                    </div>
                    {bnpbWarning.warnings.length > 0 ? (
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {bnpbWarning.warnings.map((warning: any, index: number) => (
                          <div key={`${warning.district}-${warning.level}-${index}`} className="p-3 bg-white/5 rounded-md border border-white/10">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[10px] font-black">{warning.district}</p>
                              <span className="text-[8px] px-2 py-1 rounded-full bg-amber-500/20 text-amber-300 font-black">{warning.level}</span>
                            </div>
                            {(warning.potential || warning.impact) && <p className="text-[9px] text-slate-300 mt-1">{warning.potential || warning.impact}</p>}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-md">
                        <p className="text-[9px] text-emerald-300 font-bold">Tidak ada peringatan aktif untuk wilayah Banjarnegara pada periode ini.</p>
                      </div>
                    )}
                    <p className="text-[8px] text-slate-400">Sumber: Peringatan Dini BNPB/BMKG. Status peringatan adalah informasi operasional dan bukan skor risiko permanen.</p>
                  </div>
                </div>
              )}

              {activeTool === "slope_vulnerability" && steepSlopeBuildings && (
                <div className="space-y-4 animate-in zoom-in-95">
                  <div className="p-5 bg-slate-900 text-white rounded-md border-t-4 border-orange-500 shadow-xl space-y-4">
                    <div className="flex justify-between items-start border-b border-white/10 pb-3">
                      <div>
                        <h4 className="font-black uppercase text-sm leading-tight">Hasil Analisis</h4>
                        <p className="text-[9px] text-slate-400 font-bold uppercase mt-1">Pemukiman di Lereng Terjal</p>
                      </div>
                      <Mountain className="w-5 h-5 text-orange-500" />
                    </div>
                    <div className="bg-white/5 p-3 rounded-md flex items-center gap-4">
                      <div className="w-10 h-10 bg-orange-500/20 rounded-sm flex items-center justify-center text-orange-500 font-black">{steepSlopeBuildings.features?.length || 0}</div>
                      <div>
                        <p className="text-[8px] opacity-50 uppercase font-black">Bangunan Terdeteksi</p>
                        <p className="text-[10px] font-bold">Kemiringan &gt; 40°</p>
                      </div>
                    </div>
                    <div className="p-3 bg-orange-500/10 border border-orange-500/20 rounded-md">
                      <p className="text-[9px] text-orange-300 font-bold">Bangunan berwarna oranye di peta berada pada lereng lebih dari 40° berdasarkan DEM lokal.</p>
                    </div>
                  </div>
                </div>
              )}

              {activeTool === "infra_vulnerability" && vulnerableRoads && (
                <div className="space-y-4 animate-in zoom-in-95">
                  <div className="p-5 bg-slate-900 text-white rounded-md border-t-4 border-red-500 shadow-xl space-y-4">
                    <div className="flex justify-between items-start border-b border-white/10 pb-3">
                      <div>
                        <h4 className="font-black uppercase text-sm leading-tight">Hasil Analisis</h4>
                        <p className="text-[9px] text-slate-400 font-bold uppercase mt-1">Kerentanan Infrastruktur</p>
                      </div>
                      <Building2 className="w-5 h-5 text-red-500" />
                    </div>

                    {/* Vulnerable Roads */}
                    <div className="bg-white/5 p-3 rounded-md flex items-center gap-4">
                      <div className="w-10 h-10 bg-red-500/20 rounded-sm flex items-center justify-center text-red-500 font-black">{vulnerableRoads.features?.length || 0}</div>
                      <div>
                        <p className="text-[8px] opacity-50 uppercase font-black">Jalan Berisiko</p>
                        <p className="text-[10px] font-bold">Di zona bahaya</p>
                      </div>
                    </div>

                    {/* Vulnerable Buildings */}
                    {vulnerableBuildings && (
                      <div className="bg-white/5 p-3 rounded-md flex items-center gap-4">
                        <div className="w-10 h-10 bg-orange-500/20 rounded-sm flex items-center justify-center text-orange-500 font-black">{vulnerableBuildings.features?.length || 0}</div>
                        <div>
                          <p className="text-[8px] opacity-50 uppercase font-black">Bangunan Berisiko</p>
                          <p className="text-[10px] font-bold">Di zona bahaya</p>
                        </div>
                      </div>
                    )}

                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-md">
                      <p className="text-[9px] text-red-300 font-bold">⚠️ Infrastruktur berwarna merah di peta menunjukkan lokasi yang berisiko</p>
                    </div>
                  </div>
                </div>
              )}

              {activeTool === "weather_risk" && Array.isArray(weatherData) && weatherData.length > 0 && (
                <div className="space-y-4 animate-in zoom-in-95">
                  <div className="p-5 bg-slate-900 text-white rounded-md border-t-4 border-blue-500 shadow-xl space-y-4">
                    <div className="flex justify-between items-start border-b border-white/10 pb-3">
                      <div>
                        <h4 className="font-black uppercase text-sm leading-tight">Prediksi Cuaca Banjarnegara</h4>
                        <p className="text-[9px] text-slate-400 font-bold uppercase mt-1">Seluruh desa · 7 hari ke depan · Open-Meteo</p>
                      </div>
                      <Droplets className="w-5 h-5 text-blue-500" />
                    </div>

                    {/* Kabupaten-wide summary */}
                    {(() => {
                      const valid = weatherData.filter((loc: any) => loc.data?.precipitation?.length);
                      const dates = valid[0]?.data?.dates || [];
                      const totals = dates.map((_: string, day: number) => valid.reduce((sum: number, loc: any) => sum + (Number(loc.data.precipitation[day]) || 0), 0) / Math.max(valid.length, 1));
                      const overallMax = Math.max(...valid.map((loc: any) => Math.max(...(loc.data.precipitation || [0]))), 0);
                      const maxColor = overallMax > 50 ? "#ef4444" : (overallMax > 20 ? "#f59e0b" : "#10b981");
                      const districtCount = new Set(valid.map((loc: any) => loc.district)).size;
                      return (
                        <>
                        <div className="grid grid-cols-2 gap-2 mb-3">
                          <div className="bg-white/5 p-3 rounded-md"><p className="text-[8px] opacity-50 uppercase font-black">Cakupan data</p><p className="text-lg font-black">{valid.length}/{weatherData.length} desa</p><p className="text-[9px] text-slate-400">{districtCount} kecamatan</p></div>
                          <div className="bg-white/5 p-3 rounded-md"><p className="text-[8px] opacity-50 uppercase font-black">Puncak 7 hari</p><p className="text-lg font-black" style={{ color: maxColor }}>{overallMax.toFixed(1)} mm</p><p className="text-[9px] text-slate-400">lokasi terbasah</p></div>
                        </div>
                        <div className="bg-white/5 p-3 rounded-md mb-3">
                          <p className="text-[8px] opacity-50 uppercase font-black mb-2">Rata-rata seluruh desa per hari (mm)</p>
                          <div className="grid grid-cols-7 gap-1">{totals.map((total: number, day: number) => <div key={dates[day] || day} className="text-center"><p className="text-[8px] text-slate-400">{dates[day]?.slice(5) || `H${day + 1}`}</p><p className="text-[10px] font-black">{total.toFixed(1)}</p></div>)}</div>
                        </div>
                        <div className="bg-white/5 p-3 rounded-md">
                          <p className="text-[8px] opacity-50 uppercase font-black">Curah hujan per desa</p>
                          <div className="space-y-1 max-h-64 overflow-y-auto mt-2">

                        {valid
                          .filter((loc: any) => loc.data?.precipitation?.length)
                          .sort((a: any, b: any) => (b.data.precipitation[0] || 0) - (a.data.precipitation[0] || 0))
                          .map((loc: any) => {
                            const todayRain = Number(loc.data.precipitation[0]) || 0;
                            const color = todayRain > 50 ? "#ef4444" : (todayRain > 20 ? "#f59e0b" : (todayRain > 5 ? "#3b82f6" : "#10b981"));
                            return <div key={loc.id} className="flex items-center justify-between text-[9px] border-b border-white/5 py-1"><div><span className="font-bold">{loc.name}</span><span className="text-slate-500 ml-2">{loc.district}</span></div><span className="font-black" style={{ color }}>{todayRain.toFixed(1)} mm</span></div>;
                          })}
                          </div>
                        </div>
                        </>
                      );
                    })()}
                    <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-md">
                      <p className="text-[9px] text-blue-300 font-bold">Angka peta menunjukkan curah hujan hari pertama dalam mm. Klik marker untuk melihat rincian tujuh hari.</p>
                    </div>
                  </div>
                </div>
              )}

              {activeTool === "landslide_risk" && rainRisk && (
                <div className="p-4 rounded-md text-white space-y-3 shadow-lg" style={{ backgroundColor: rainRisk.color }}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[9px] font-black uppercase opacity-75">Skor gabungan (0–100)</p>
                      <p className="text-3xl font-black">{rainRisk.score}</p>
                    </div>
                    <p className="text-sm font-black uppercase text-right">{rainRisk.status}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[9px] font-bold">
                    <div className="rounded-sm bg-black/15 p-2"><p className="opacity-70">NASA 40%</p><p>{rainRisk.nasaScore}/100</p><p className="opacity-70">{rainRisk.nasaCount} titik lokal</p></div>
                    <div className="rounded-sm bg-black/15 p-2"><p className="opacity-70">Hujan 35%</p><p>{Math.round(rainRisk.rainScore)}/100</p><p className="opacity-70">Maks {rainRisk.rain.toFixed(1)} mm/hari</p></div>
                    <div className="rounded-sm bg-black/15 p-2"><p className="opacity-70">Tanah 25%</p><p>{rainRisk.soilScore}/100</p><p className="opacity-70">{rainRisk.soilLevel}</p></div>
                  </div>
                  <p className="text-[9px] opacity-80">Tanah: {rainRisk.soilName}. NASA hanya menghitung titik yang berada dalam bbox Banjarnegara; data fallback luar wilayah tidak digunakan.</p>
                </div>
              )}

              {loading && (
                <div className="flex flex-col gap-3 p-5 bg-slate-50 rounded-md border border-slate-100 animate-in fade-in zoom-in-95">
                  <div className="flex justify-between items-center"><div className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-red-600" /><span className="text-[10px] font-black text-slate-700 uppercase tracking-tighter">Analisis Berjalan</span></div><span className="text-[10px] font-black text-red-600">{progress}%</span></div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden"><div className="h-full bg-red-600 transition-all duration-300 ease-out" style={{ width: `${progress}%` }}></div></div>
                  <div className="flex items-start gap-2 rounded-sm border border-red-100 bg-white px-3 py-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-red-500" />
                    <p className="text-[9px] leading-relaxed font-bold text-slate-600">{analysisStage}</p>
                  </div>
                  <p className="text-[8px] text-slate-400 font-bold uppercase text-center italic">Perhitungan spasial berjalan. Waktu bergantung pada jumlah desa dan kompleksitas geometri.</p>
                  <button onClick={()=>{stopRef.current=true; setLoading(false);}} className="mt-2 w-full py-2 border-2 border-slate-200 text-slate-400 hover:text-red-600 rounded-md font-black text-[9px] uppercase">Batalkan</button>
                </div>
              )}

              {activeTool !== "stats" && !loading && !results && !vulnerableRoads && !steepSlopeBuildings && !bnpbWarning && !weatherData && !quakeData && ewsRecommendations.length === 0 && nasaData.length === 0 && nasaLandslides.length === 0 && (
                <button onClick={()=>runAnalysis(activeTool)} className="w-full py-4 bg-red-600 text-white rounded-md font-black text-[11px] uppercase shadow-lg hover:bg-red-700 flex items-center justify-center gap-2 active:scale-95 transition-all">
                  <Zap className="w-4 h-4" /> Jalankan Analisis
                </button>
              )}

              {(results || vulnerableRoads || steepSlopeBuildings || bnpbWarning || weatherData || quakeData || ewsRecommendations.length > 0) && (
                <div className="p-4 bg-green-50 border-2 border-green-100 rounded-md text-center">
                  <div className="flex items-center justify-center gap-2 text-green-700 font-black text-[10px] uppercase mb-3"><ShieldAlert className="w-4 h-4" /> Hasil Tersaji</div>
                  <button onClick={()=>{setResults(null); setVulnerableRoads(null); setVulnerableBuildings(null); setSteepSlopeBuildings(null); setWeatherData(null); setQuakeData(null); setEwsRecommendations([]); setNasaData([]); setNasaLandslides([]); setRainRisk(null);}} className="w-full py-2 bg-white border border-green-200 rounded-md text-[9px] font-black text-green-600 uppercase hover:bg-green-100 transition-all">Bersihkan Hasil</button>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 relative bg-slate-100">
        <MapContainer center={[-7.36, 109.68]} zoom={11} maxBounds={[[-7.7, 109.2], [-7.0, 110.1]]} className="h-full w-full" zoomControl={false}>
          <ZoomControl position="topright" /><ScaleControl position="bottomright" /><TileLayer url={tileUrl} attribution={tileAttribution} />
          <DistrictNavigation
            districts={data["simtaru/batas_kecamatan.geojson"]}
            villages={data["peta_desa.geojson"]}
            selectedDistrict={mapDistrict}
            selectedVillage={mapVillage}
            onSelect={(district) => { setMapDistrict(district); setMapVillage(null); setHazardScale(null); }}
          />

          {data["peta_desa.geojson"] && (activeTool === "hazard_scale" && hazardScale || mapDistrict) && (
            <GeoJSON
              key={activeTool === "hazard_scale" ? `hazard-${hazardScale ? "ready" : "empty"}-${hazardMode}` : `village-${mapDistrict || "none"}`}
              data={activeTool === "hazard_scale" && hazardScale ? hazardScale : {
                ...data["peta_desa.geojson"],
                features: data["peta_desa.geojson"].features.filter((feature: any) => normalizeDistrictName(feature.properties?.Kecamatan) === normalizeDistrictName(districtVillageValue(mapDistrict)))
              }}
              style={(f: any) => {
                if (results) {
                  const val = hotspotValueById.get(f.properties.OBJECTID) ?? 0;
                  const color = val > 10 ? "#7f1d1d" : (val > 5 ? "#dc2626" : (val > 0 ? "#f87171" : "#10b981"));
                  return { fillColor: color, fillOpacity: 0.6, color: "#fff", weight: 0.5 };
                }
                if (activeTool === "hazard_scale" && hazardScale) {
                  const match = hazardScale.features.find((feature: any) => feature.properties.OBJECTID === f.properties.OBJECTID);
                  const level = match?.properties?.[hazardMode === "landslide" ? "hazard_landslide_level" : "hazard_flood_level"] || "Rendah";
                  return { fillColor: hazardColor(level), fillOpacity: 0.65, color: "#fff", weight: 0.7 };
                }
                const isSel = villageStats?.name === f.properties.Nama_Desa_;
                return { color: isSel?"#ef4444":"#64748b", weight: isSel?3:1, fillOpacity: isSel?0.3:0.05, fillColor: isSel?"#ef4444":"#fff" };
              }}
              filter={(f: any) => {
                if (!results) return true;
                if (activeToolRef.current !== "hotspot") return true;
                const val = hotspotValueById.get(f.properties.OBJECTID) ?? 0;
                if (val > 10) return hotspotFilter.tinggi;
                if (val > 5) return hotspotFilter.menengah;
                return hotspotFilter.rendah;
              }}
              onEachFeature={(f,l) => l.on('click', () => {
                if (activeToolRef.current === "stats") handleVillageClick(f);
                if (activeToolRef.current === "hazard_scale" && hazardScale) {
                  const match = hazardScale.features.find((feature: any) => feature.properties.OBJECTID === f.properties.OBJECTID);
                  const p = match?.properties || f.properties;
                  if (p?.hazard_landslide_level || p?.hazard_flood_level) {
                    const prefix = hazardMode === "landslide" ? "hazard_landslide" : "hazard_flood";
                    const isLandslide = hazardMode === "landslide";
                    const score = Number(p[`${prefix}_avg`]);
                    const factors = [
                      { label: "Kemiringan lereng", score: Number(p.hazard_slope_score || 0), weight: isLandslide ? 42.5 : 17, detail: `kelas ${Number(p.hazard_slope_score || 0).toFixed(2)} / 5` },
                      { label: "Jenis tanah", score: Number(p[isLandslide ? "hazard_soil_landslide_score" : "hazard_soil_flood_score"] || 0), weight: isLandslide ? 25.5 : 17, detail: `${String(p.hazard_soil_name || "Tidak tersedia")} · kelas ${Number(p[isLandslide ? "hazard_soil_landslide_score" : "hazard_soil_flood_score"] || 0).toFixed(2)} / 5` },
                      { label: "Jarak dari sungai", score: Number(p.hazard_river_score || 0), weight: isLandslide ? 17 : 51, detail: `rata-rata ${Number(p.hazard_river_distance || 0).toLocaleString("id-ID")} m · kelas ${Number(p.hazard_river_score || 0).toFixed(2)} / 5` },
                      ...(p.hazard_rainfall_7d_score == null ? [] : [{ label: "Curah hujan 7 hari terakhir", score: Number(p.hazard_rainfall_7d_score), weight: 15, detail: `${Number(p.hazard_rainfall_7d_mm).toFixed(1)} mm · kelas ${Number(p.hazard_rainfall_7d_score).toFixed(2)} / 5` }]),
                    ].sort((a, b) => (b.score * b.weight) - (a.score * a.weight));
                    const factorsHtml = factors.map((factor, index) => `<li><strong>${index + 1}. ${escapePopupHtml(factor.label)}</strong>: ${escapePopupHtml(factor.detail)}<br/><small>Kontribusi bobot ${factor.weight}%</small></li>`).join("");
                    const rainfallHtml = p.hazard_rainfall_7d_score == null
                      ? "Tidak tersedia"
                      : `${Number(p.hazard_rainfall_7d_mm).toFixed(1)} mm · kelas ${Number(p.hazard_rainfall_7d_score).toFixed(0)} / 5`;
                    let historicalByTypeHtml = "Tidak ada kejadian tercatat";
                    try {
                      const byType = JSON.parse(p.hazard_historical_disaster_by_type || "{}");
                      historicalByTypeHtml = Object.entries(byType).map(([type, count]) => `${escapePopupHtml(type)}: ${count}`).join("<br/>") || historicalByTypeHtml;
                    } catch { /* keep fallback */ }
                    l.bindPopup(`<div style="min-width:270px"><strong>${escapePopupHtml(p.Nama_Desa_ || p.NAMA_DESA || "Desa")}</strong><hr/><strong>Detail ${isLandslide ? "Bahaya Longsor" : "Bahaya Banjir"}</strong><br/>Skor rata-rata: ${score.toFixed(2)} / 5<br/>Skor maksimum: ${Number(p[`${prefix}_max`]).toFixed(2)} / 5<br/>Kelas: <strong style="color:${hazardColor(p[`${prefix}_level`])}">${escapePopupHtml(p[`${prefix}_level`])}</strong><br/>Luas rawan: ${p[`${prefix}_area`]}%<hr/><strong>Faktor penyebab</strong><ol style="padding-left:18px;margin:6px 0">${factorsHtml}</ol><small>Curah hujan 7 hari terakhir: ${rainfallHtml}<br/>Periode: ${escapePopupHtml(p.hazard_rainfall_7d_start || "-")} s.d. ${escapePopupHtml(p.hazard_rainfall_7d_end || "-")}<br/>Sumber: ${escapePopupHtml(p.hazard_rainfall_7d_source || "Open-Meteo Archive")}<br/>Cakupan layer tanah: ${p.hazard_soil_coverage ?? 0}% · Sampel: ${p.hazard_samples}</small><hr/><strong>Riwayat bencana</strong><br/><small>Total kejadian 2021-2026: <strong>${Number(p.hazard_historical_disaster_count || 0)}</strong><br/>Jenis kejadian:<br/>${historicalByTypeHtml}<br/>Skor frekuensi: ${Number(p.hazard_historical_disaster_score || 1).toFixed(0)} / 5<br/>Sumber: ${escapePopupHtml(p.hazard_historical_disaster_source || "Arsip repository")}</small><hr/><small>Bobot riwayat bencana: 10%. Bobot curah hujan: 15% bila data tersedia.</small></div>`).openPopup();
                  }
                }
              })}
            />
          )}

          {vulnerableRoads && <GeoJSON data={vulnerableRoads} style={{ color: "#ef4444", weight: 5 }} />}
          {activeTool === "slope_vulnerability" && steepSlopeBuildings && (
            <GeoJSON
              data={steepSlopeBuildings}
              style={{ color: "#9a3412", weight: 1, fillColor: "#f97316", fillOpacity: 0.75 }}
              onEachFeature={(feature: any, layer: L.Layer) => {
                const properties = feature.properties || {};
                const name = properties.name || properties.type || "Bangunan terdeteksi";
                const slope = Number(properties.slope_degrees);
                layer.bindPopup(`<div><strong>${String(name)}</strong><br/>Kemiringan: ${Number.isFinite(slope) ? `${slope.toFixed(2)}°` : "N/A"}<br/>Ambang: &gt; 40°</div>`);
              }}
            />
          )}
          {Array.isArray(nasaLandslides) && nasaLandslides.map((l, i) => (<Marker key={`land-${i}`} position={[parseFloat(l.latitude), parseFloat(l.longitude)]} icon={L.divIcon({html:'<div class="bg-purple-600 w-3 h-3 rounded-full border border-white"></div>', className:'nasa-dot'})} />))}
          {Array.isArray(nasaData) && nasaData.map((n, i) => (<Circle key={`fire-${i}`} center={[n.lat, n.lng]} radius={500} pathOptions={{color:'red', fillColor:'red', fillOpacity:0.5}} />))}
          
          {/* Weather rain markers */}
          {activeTool === "weather_risk" && Array.isArray(weatherData) && weatherData.map((loc: any, i: number) => {
            if (!loc.data) return null;
            const todayRain = Number(loc.data.precipitation?.[0]) || 0;
            const maxRain = Math.max(...(loc.data.precipitation || [0]));
            const color = maxRain > 50 ? "#ef4444" : (maxRain > 20 ? "#f59e0b" : (maxRain > 5 ? "#3b82f6" : "#10b981"));
            const radius = Math.max(10, Math.min(40, maxRain * 0.5));
            
            return (
              <Circle
                key={`weather-${loc.id || i}`}
                center={[loc.lat, loc.lon]}
                radius={radius * 100}
                pathOptions={{ color: color, fillColor: color, fillOpacity: 0.3, weight: 2 }}
              >
                <Popup>
                  <div className="text-center">
                    <p className="font-black text-sm">{loc.name}</p>
                    <p className="text-[10px] text-gray-600">Hari ini: {todayRain.toFixed(1)} mm</p>
                    <p className="text-[10px] text-gray-600">Maks 7 hari: {maxRain.toFixed(1)} mm</p>
                  </div>
                </Popup>
              </Circle>
            );
          })}
          
          {/* Weather numbers on map */}
          {activeTool === "weather_risk" && Array.isArray(weatherData) && weatherData.map((loc: any, i: number) => {
            if (!loc.data) return null;
            const todayRain = Number(loc.data.precipitation?.[0]) || 0;
            const todayProb = Number(loc.data.probability?.[0]) || 0;
            
            // Use probability as primary indicator when rain is 0
            const displayValue = todayRain > 0 ? todayRain : Math.round(todayProb / 10);
            const color = todayProb > 80 ? "#ef4444" : (todayProb > 60 ? "#f59e0b" : (todayProb > 30 ? "#3b82f6" : "#10b981"));
            
            return (
              <Marker
                key={`weather-num-${loc.id || i}`}
                position={[loc.lat, loc.lon]}
                icon={L.divIcon({
                  html: `<div style="background:${color};color:white;border-radius:50%;width:50px;height:50px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;font-size:12px;border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,0.3);font-family:monospace;">
                    <div>${displayValue}</div>
                    <div style="font-size:7px;font-weight:700;">${todayProb}%</div>
                  </div>`,
                  className: 'weather-marker',
                  iconSize: [50, 50],
                  iconAnchor: [25, 25]
                })}
              >
                <Popup>
                  <div className="text-center space-y-1">
                    <p className="font-black text-sm">{loc.name}</p>
                    <p className="text-[10px] text-gray-600">Curah hujan: {todayRain.toFixed(1)} mm</p>
                    <p className="text-[10px] text-gray-600">Probabilitas: {todayProb}%</p>
                    {todayRain === 0 && todayProb > 50 && (
                      <p className="text-[9px] text-orange-600 font-bold">⚠️ Berpotensi hujan</p>
                    )}
                  </div>
                </Popup>
              </Marker>
            );
          })}
          
          {/* Earthquake marker */}
          {activeTool === "earthquake" && quakeData && quakeData.Coordinates && (() => {
            // Parse BMKG coordinates: "2.05 LU - 128.34 BT" or similar format
            const coordMatch = quakeData.Coordinates.match(/([\d.-]+)\s*[A-Za-z]*\s*-\s*([\d.-]+)/);
            if (!coordMatch) return null;
            
            const lat = parseFloat(coordMatch[1]);
            const lon = parseFloat(coordMatch[2]);
            
            if (isNaN(lat) || isNaN(lon)) return null;
            
            return (
              <Marker
                position={[lat, lon]}
                icon={L.divIcon({
                  html: `<div style="background:#ef4444;color:white;border-radius:50%;width:60px;height:60px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:900;font-size:16px;border:3px solid white;box-shadow:0 4px 8px rgba(0,0,0,0.4);font-family:monospace;animation:pulse 2s infinite;">
                    <div style="font-size:14px;">${quakeData.Magnitude}</div>
                    <div style="font-size:7px;font-weight:700;">SR</div>
                  </div>`,
                  className: 'earthquake-marker',
                  iconSize: [60, 60],
                  iconAnchor: [30, 30]
                })}
              >
                <Popup>
                  <div className="text-center space-y-1 min-w-[200px]">
                    <p className="font-black text-base text-red-600">GEMPA TERKINI</p>
                    <div className="border-t border-b border-gray-200 py-2 my-2 space-y-1">
                      <p className="text-[11px]"><span className="font-bold">Magnitude:</span> {quakeData.Magnitude} SR</p>
                      <p className="text-[11px]"><span className="font-bold">Kedalaman:</span> {quakeData.Kedalaman}</p>
                      <p className="text-[11px]"><span className="font-bold">Wilayah:</span> {quakeData.Wilayah}</p>
                      <p className="text-[11px]"><span className="font-bold">Waktu:</span> {quakeData.Tanggal}</p>
                      <p className="text-[11px]"><span className="font-bold">Jam:</span> {quakeData.Jam}</p>
                      <p className="text-[11px]"><span className="font-bold">Koordinat:</span> {quakeData.Coordinates}</p>
                      {quakeData.Potensi && (
                        <p className="text-[10px] text-orange-600 font-bold mt-2">⚠️ {quakeData.Potensi}</p>
                      )}
                    </div>
                    <p className="text-[8px] text-gray-400">Sumber: BMKG</p>
                  </div>
                </Popup>
              </Marker>
            );
          })()}
        </MapContainer>
      </main>
        </>
      )}
    </div>
  );
}
