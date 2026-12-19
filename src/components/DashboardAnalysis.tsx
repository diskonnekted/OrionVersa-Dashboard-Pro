"use client";
import { useEffect, useMemo, useState, useRef } from "react";
import { MapContainer, TileLayer, GeoJSON, ZoomControl, useMap, ScaleControl, Marker, Popup, Polyline, Circle } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import * as turf from "@turf/turf";
import { 
  Loader2, BrainCircuit, ShieldAlert, MapPin, Zap, AlertTriangle, 
  Activity, Milestone, Navigation, Flame, Globe, Building2,
  TrendingUp, Mountain, Map as MapIcon, Droplets, Ruler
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
  { id: "infra_vulnerability", title: "Kerentanan Infrastruktur", icon: "fa-road-barrier", desc: "Cek jalan & gedung di zona bahaya.", type: "Intersection" },
  { id: "landslide_risk", title: "Risiko Longsor (NASA)", icon: "fa-hill-rockslide", desc: "Katalog NASA + Hujan + Tanah.", type: "Multi-Source" },
  { id: "hotspot", title: "Hotspot Bencana", icon: "fa-fire", desc: "Zona merah akumulasi kejadian.", type: "Density" },
  { id: "groundwater", title: "GRACE‑FO Air Tanah", icon: "fa-droplet", desc: "Anomali simpanan air total (regional).", type: "Satellite" },
  { id: "slope_vulnerability", title: "Analisis Lereng Terjal", icon: "fa-mountain-sun", desc: "Deteksi pemukiman di lereng > 40°.", type: "Topography" },
  { id: "nasa_fire", title: "Satelit Hotspot", icon: "fa-satellite", desc: "Titik panas thermal (NASA FIRMS).", type: "Satellite" },
  { id: "weather_risk", title: "Prediksi Cuaca", icon: "fa-cloud-showers-heavy", desc: "Analisis curah hujan 7 hari.", type: "Open-Meteo" },
  { id: "earthquake", title: "Gempa Terkini", icon: "fa-house-crack", desc: "Pantauan gempa terbaru (BMKG).", type: "BMKG API" }
];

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
  
  // Check if any key matches
  for (const [key, value] of Object.entries(SOIL_DANGER_MAP)) {
    if (soilName.includes(key)) {
      return value;
    }
  }
  
  // Default for unknown soil types
  return { level: "UNKNOWN", color: "#6b7280", risk: "Karakteristik tidak diketahui", icon: "fa-question-circle" };
}

export default function DashboardAnalysis({ mapTheme = "light" }: { mapTheme?: "light" | "dark" }) {
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [data, setData] = useState<Record<string, any>>({});
  const [vulnerableRoads, setVulnerableRoads] = useState<any | null>(null);
  const [vulnerableBuildings, setVulnerableBuildings] = useState<any | null>(null);
  const [steepSlopeBuildings, setSteepSlopeBuildings] = useState<any | null>(null);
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
  const [loading, setLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [failedDataFiles, setFailedDataFiles] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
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
      "peta_desa.geojson", 
      "bencana-banjarnegara-2025.normalized.geojson",
      "bencana-banjarnegara-2024.normalized.geojson",
      "bencana-banjarnegara-2023.normalized.geojson",
      "bencana-banjarnegara-2022.normalized.geojson",
      "bencana-banjarnegara-2021.normalized.geojson",
      "tanah-jateng.geojson",  // Soil data
      "sungai.geojson",         // River data for risk calculation
      "jalan.geojson",          // Road data for infrastructure analysis
      "buildings_banjarnegara.geojson"  // Building data for infrastructure analysis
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
      ["2025","2024","2023","2022","2021"].forEach(y => {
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
      
      const centroid = turf.centroid(feature);
      const soil = data["tanah-jateng.geojson"]?.features?.find((s: any) => turf.booleanPointInPolygon(centroid, s));
      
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
        name: soil.properties?.MACAM_TANA || "N/A",
        bahanInduk: soil.properties?.BAHAN_INDU || "N/A",
        fisiografi: soil.properties?.FISIOGRAFI || "N/A",
        ...getSoilDangerLevel(soil.properties?.MACAM_TANA || "N/A")
      } : {
        name: "N/A",
        bahanInduk: "N/A",
        fisiografi: "N/A",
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
    setLoading(true); setProgress(0); stopRef.current = false;
    let allDisasters: any[] = [];
    ["2025","2024","2023","2022","2021"].forEach(y => { if(data[`bencana-banjarnegara-${y}.normalized.geojson`]) allDisasters.push(...data[`bencana-banjarnegara-${y}.normalized.geojson`].features); });
    const disasterPoints = turf.featureCollection(allDisasters.filter(f => f.geometry.type === "Point"));

    if (toolId === "hotspot") {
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
        const nasaJson = await fetchJsonSafe<any[]>("/sungai/api/proxy/external?service=nasa_landslide", []);
        setNasaLandslides(nasaJson);
        const weatherRes = await fetch("https://api.open-meteo.com/v1/forecast?latitude=-7.36&longitude=109.68&daily=rain_sum&timezone=auto");
        const weatherJson = await weatherRes.json();
        const maxRain = Math.max(...weatherJson.daily.rain_sum);
        setRainRisk({ rain: maxRain, status: maxRain > 50 ? "BAHAYA" : (maxRain > 20 ? "WASPADA" : "AMAN"), color: maxRain > 50 ? "#ef4444" : (maxRain > 20 ? "#f59e0b" : "#10b981") });
        setProgress(100);
      } catch (e) { alert("Error API"); }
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
      // Fetch weather data for multiple points in Banjarnegara
      const locations = [
        { lat: -7.36, lon: 109.68, name: "Banjarnegara" },
        { lat: -7.30, lon: 109.60, name: "Wanayasa" },
        { lat: -7.40, lon: 109.75, name: "Punggelan" },
        { lat: -7.32, lon: 109.55, name: "Madukara" },
        { lat: -7.42, lon: 109.65, name: "Karangkobar" },
        { lat: -7.28, lon: 109.70, name: "Pagentan" },
        { lat: -7.38, lon: 109.58, name: "Bawang" },
        { lat: -7.45, lon: 109.72, name: "Susukan" }
      ];
      
      console.log("Fetching weather data for", locations.length, "locations...");
      
      const weatherPromises = locations.map(loc => 
        fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&daily=precipitation_sum,rain_sum,precipitation_probability_max&timezone=Asia/Jakarta&forecast_days=7`)
          .then(r => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
          })
          .then(data => {
            console.log(`Weather data for ${loc.name}:`, data.daily);
            return { ...loc, data: data.daily };
          })
          .catch(e => {
            console.error(`Error fetching weather for ${loc.name}:`, e.message);
            return { ...loc, data: null, error: e.message };
          })
      );
      
      const results = await Promise.all(weatherPromises);
      console.log("All weather data:", results);
      setWeatherData(results);
      setProgress(100);
    }
    else if (toolId === "slope_vulnerability") {
       alert("Data model elevasi digital (DEM) untuk analisis lereng belum tersedia.");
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
            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900">
              <p className="text-[9px] font-black uppercase">Data parsial</p>
              <p className="text-[10px] mt-1 leading-snug">Sebagian sumber tidak dapat dimuat. Hasil analisis tidak mencakup: {failedDataFiles.join(", ")}</p>
            </div>
          )}
          {!activeTool ? (
            <div className="space-y-2">
              <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2 mb-4">Pilih Instrumen</h4>
              {TOOLS.map(t => (
                <button key={t.id} onClick={()=>{setActiveTool(t.id); setResults(null); setVulnerableRoads(null); setVillageStats(null); setNasaData([]); setNasaLandslides([]); setRainRisk(null); setWeatherData(null); setQuakeData(null);}} className="w-full text-left p-4 border-2 border-slate-50 rounded-2xl hover:border-red-500 hover:bg-red-50 transition-all group">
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
              <button onClick={()=>{setActiveTool(null); setVillageStats(null); setResults(null); setVulnerableRoads(null); setVulnerableBuildings(null); setSteepSlopeBuildings(null); setWeatherData(null); setQuakeData(null); setNasaData([]); setNasaLandslides([]); setRainRisk(null);}} className="text-[9px] font-black text-slate-400 uppercase flex items-center gap-1 hover:text-red-600 transition-colors">← Kembali ke Menu</button>
              
              <div className="p-4 bg-red-50 rounded-2xl border border-red-100">
                <h3 className="font-black text-red-900 uppercase text-xs mb-1">{(TOOLS.find((t: any)=>t.id===activeTool) as any).title}</h3>
                <p className="text-[10px] text-red-700 italic">{(TOOLS.find((t: any)=>t.id===activeTool) as any).desc}</p>
              </div>

              {activeTool === "stats" && (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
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
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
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
                  <div className="mt-3 p-2 bg-amber-50 border border-amber-200 rounded-lg">
                    <p className="text-[9px] text-amber-800 font-bold">⚠️ Catatan: Membutuhkan waktu 10-30 detik tergantung ukuran data.</p>
                  </div>
                </div>
              )}

              {activeTool === "weather_risk" && (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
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
                  <div className="mt-3 p-2 bg-blue-50 border border-blue-200 rounded-lg space-y-1">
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
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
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
                  <div className="mt-3 p-2 bg-amber-50 border border-amber-200 rounded-lg">
                    <p className="text-[9px] text-amber-800 font-bold">📡 Sumber: BMKG (Badan Meteorologi dan Geofisika)</p>
                  </div>
                </div>
              )}

              {activeTool === "groundwater" && (
                <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-[9px] font-black text-slate-700 uppercase tracking-widest">GRACE‑FO Air Tanah (Banjarnegara)</p>
                    <span className="text-[9px] font-bold text-slate-400 uppercase">Bulanan</span>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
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
                <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3">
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

              {activeTool === "stats" && villageStats && (
                <div className="space-y-4 animate-in zoom-in-95">
                  <div className="p-5 bg-slate-900 text-white rounded-2xl border-t-4 border-red-500 shadow-xl space-y-4">
                    <div className="flex justify-between items-start border-b border-white/10 pb-3"><div><h4 className="font-black uppercase text-sm leading-tight">Desa {villageStats.name}</h4><p className="text-[9px] text-slate-400 font-bold uppercase mt-1">{villageStats.district}</p></div><ShieldAlert className="w-5 h-5 text-red-500" /></div>

                    {/* Total Bencana */}
                    <div className="bg-white/5 p-3 rounded-xl flex items-center gap-4">
                      <div className="w-10 h-10 bg-red-500/20 rounded-lg flex items-center justify-center text-red-500 font-black">{villageStats.landslides}</div>
                      <div>
                        <p className="text-[8px] opacity-50 uppercase font-black">Total Bencana</p>
                        <p className="text-[10px] font-bold">Terdata historis (2021-2025)</p>
                      </div>
                    </div>

                    {/* Breakdown per Jenis Bencana */}
                    {villageStats.byType && Object.keys(villageStats.byType).length > 0 && (
                      <div className="bg-white/5 p-3 rounded-xl space-y-2">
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
                      <div className="bg-white/5 p-3 rounded-xl space-y-2">
                        <p className="text-[8px] opacity-50 uppercase font-black">Bencana per Tahun</p>
                        <div className="flex gap-2">
                          {Object.entries(villageStats.byYear).map(([year, count]) => (
                            <div key={year} className="flex-1 bg-white/5 rounded-lg p-2 text-center">
                              <p className="text-[8px] opacity-50 uppercase font-black">{year}</p>
                              <p className="text-lg font-black">{count as number}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Risiko Bantaran Sungai */}
                    <div className="bg-white/5 p-3 rounded-xl flex items-center gap-4">
                      <div className="w-10 h-10 bg-blue-500/20 rounded-lg flex items-center justify-center text-blue-500"><Droplets className="w-5 h-5" /></div>
                      <div>
                        <p className="text-[8px] opacity-50 uppercase font-black">Risiko Bantaran</p>
                        <p className="text-sm font-black text-blue-400">{villageStats.riverRisk}% Wilayah</p>
                      </div>
                    </div>

                    {/* Jenis Tanah */}
                    <div className="bg-white/5 p-3 rounded-xl space-y-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-amber-500/20 rounded-lg flex items-center justify-center text-amber-500"><MapIcon className="w-5 h-5" /></div>
                        <div className="flex-1">
                          <p className="text-[8px] opacity-50 uppercase font-black">Jenis Tanah</p>
                          <p className="text-[10px] font-bold leading-tight">{villageStats.soil?.name || "N/A"}</p>
                        </div>
                      </div>
                      
                      {/* Danger Level Badge */}
                      {villageStats.soil?.level && villageStats.soil.level !== "N/A" && (
                        <div className="flex items-center justify-between px-3 py-2 bg-white/5 rounded-lg">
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
                        <div className="px-3 py-2 bg-white/5 rounded-lg">
                          <p className="text-[9px] text-white/70 font-bold">{villageStats.soil.risk}</p>
                        </div>
                      )}
                      
                      {/* Bahan Induk & Fisiografi */}
                      {villageStats.soil?.bahanInduk && villageStats.soil.bahanInduk !== "N/A" && (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="px-3 py-2 bg-white/5 rounded-lg">
                            <p className="text-[7px] opacity-50 uppercase font-black">Bahan Induk</p>
                            <p className="text-[9px] text-white font-bold">{villageStats.soil.bahanInduk}</p>
                          </div>
                          <div className="px-3 py-2 bg-white/5 rounded-lg">
                            <p className="text-[7px] opacity-50 uppercase font-black">Fisiografi</p>
                            <p className="text-[9px] text-white font-bold">{villageStats.soil.fisiografi}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTool === "infra_vulnerability" && vulnerableRoads && (
                <div className="space-y-4 animate-in zoom-in-95">
                  <div className="p-5 bg-slate-900 text-white rounded-2xl border-t-4 border-red-500 shadow-xl space-y-4">
                    <div className="flex justify-between items-start border-b border-white/10 pb-3">
                      <div>
                        <h4 className="font-black uppercase text-sm leading-tight">Hasil Analisis</h4>
                        <p className="text-[9px] text-slate-400 font-bold uppercase mt-1">Kerentanan Infrastruktur</p>
                      </div>
                      <Building2 className="w-5 h-5 text-red-500" />
                    </div>

                    {/* Vulnerable Roads */}
                    <div className="bg-white/5 p-3 rounded-xl flex items-center gap-4">
                      <div className="w-10 h-10 bg-red-500/20 rounded-lg flex items-center justify-center text-red-500 font-black">{vulnerableRoads.features?.length || 0}</div>
                      <div>
                        <p className="text-[8px] opacity-50 uppercase font-black">Jalan Berisiko</p>
                        <p className="text-[10px] font-bold">Di zona bahaya</p>
                      </div>
                    </div>

                    {/* Vulnerable Buildings */}
                    {vulnerableBuildings && (
                      <div className="bg-white/5 p-3 rounded-xl flex items-center gap-4">
                        <div className="w-10 h-10 bg-orange-500/20 rounded-lg flex items-center justify-center text-orange-500 font-black">{vulnerableBuildings.features?.length || 0}</div>
                        <div>
                          <p className="text-[8px] opacity-50 uppercase font-black">Bangunan Berisiko</p>
                          <p className="text-[10px] font-bold">Di zona bahaya</p>
                        </div>
                      </div>
                    )}

                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl">
                      <p className="text-[9px] text-red-300 font-bold">⚠️ Infrastruktur berwarna merah di peta menunjukkan lokasi yang berisiko</p>
                    </div>
                  </div>
                </div>
              )}

              {activeTool === "weather_risk" && Array.isArray(weatherData) && weatherData.length > 0 && (
                <div className="space-y-4 animate-in zoom-in-95">
                  <div className="p-5 bg-slate-900 text-white rounded-2xl border-t-4 border-blue-500 shadow-xl space-y-4">
                    <div className="flex justify-between items-start border-b border-white/10 pb-3">
                      <div>
                        <h4 className="font-black uppercase text-sm leading-tight">Prediksi Curah Hujan</h4>
                        <p className="text-[9px] text-slate-400 font-bold uppercase mt-1">7 Hari ke Depan</p>
                      </div>
                      <Droplets className="w-5 h-5 text-blue-500" />
                    </div>

                    {/* Max Rain Alert */}
                    {(() => {
                      const allMaxRains = weatherData.map((loc: any) => loc.data ? Math.max(...(loc.data.rain_sum || [0])) : 0);
                      const overallMax = Math.max(...allMaxRains);
                      const maxColor = overallMax > 50 ? "#ef4444" : (overallMax > 20 ? "#f59e0b" : "#10b981");
                      return (
                        <div className="bg-white/5 p-3 rounded-xl flex items-center gap-4">
                          <div className="w-10 h-10 rounded-lg flex items-center justify-center font-black text-lg" style={{ backgroundColor: maxColor + "33", color: maxColor }}>
                            {overallMax.toFixed(0)}
                          </div>
                          <div>
                            <p className="text-[8px] opacity-50 uppercase font-black">Curah Hujan Maks</p>
                            <p className="text-[10px] font-bold">mm/hari</p>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Location List */}
                    <div className="bg-white/5 p-3 rounded-xl space-y-2">
                      <p className="text-[8px] opacity-50 uppercase font-black">Curah Hujan per Lokasi</p>
                      <div className="space-y-1">
                        {weatherData.map((loc: any, idx: number) => {
                          if (!loc.data) return null;
                          const todayRain = loc.data.rain_sum?.[0] || 0;
                          const maxRain = Math.max(...(loc.data.rain_sum || [0]));
                          const color = maxRain > 50 ? "#ef4444" : (maxRain > 20 ? "#f59e0b" : (maxRain > 5 ? "#3b82f6" : "#10b981"));
                          return (
                            <div key={idx} className="flex items-center justify-between text-[9px]">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: color }}></div>
                                <span className="font-bold">{loc.name}</span>
                              </div>
                              <span className="font-black" style={{ color: color }}>{todayRain.toFixed(0)} mm</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                      <p className="text-[9px] text-blue-300 font-bold">💡 Angka di peta menunjukkan curah hujan hari ini dalam mm</p>
                    </div>
                  </div>
                </div>
              )}

              {activeTool === "landslide_risk" && rainRisk && (
                <div className="p-4 rounded-2xl text-white space-y-2 shadow-lg" style={{backgroundColor: rainRisk.color}}>
                  <p className="text-2xl font-black">{rainRisk.status}</p>
                  <p className="text-[10px] font-bold">Curah Hujan Maks: {rainRisk.rain}mm</p>
                </div>
              )}

              {loading && (
                <div className="flex flex-col gap-3 p-5 bg-slate-50 rounded-2xl border border-slate-100 animate-in fade-in zoom-in-95">
                  <div className="flex justify-between items-center"><div className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin text-red-600" /><span className="text-[10px] font-black text-slate-700 uppercase tracking-tighter">Analisis Berjalan</span></div><span className="text-[10px] font-black text-red-600">{progress}%</span></div>
                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden"><div className="h-full bg-red-600 transition-all duration-300 ease-out" style={{ width: `${progress}%` }}></div></div>
                  <p className="text-[8px] text-slate-400 font-bold uppercase text-center italic">Mohon tunggu, memproses spasial...</p>
                  <button onClick={()=>{stopRef.current=true; setLoading(false);}} className="mt-2 w-full py-2 border-2 border-slate-200 text-slate-400 hover:text-red-600 rounded-xl font-black text-[9px] uppercase">Batalkan</button>
                </div>
              )}

              {activeTool !== "stats" && !loading && !results && !vulnerableRoads && !steepSlopeBuildings && !weatherData && !quakeData && ewsRecommendations.length === 0 && nasaData.length === 0 && nasaLandslides.length === 0 && (
                <button onClick={()=>runAnalysis(activeTool)} className="w-full py-4 bg-red-600 text-white rounded-2xl font-black text-[11px] uppercase shadow-lg hover:bg-red-700 flex items-center justify-center gap-2 active:scale-95 transition-all">
                  <Zap className="w-4 h-4" /> Jalankan Analisis
                </button>
              )}

              {(results || vulnerableRoads || weatherData || quakeData || ewsRecommendations.length > 0) && (
                <div className="p-4 bg-green-50 border-2 border-green-100 rounded-2xl text-center">
                  <div className="flex items-center justify-center gap-2 text-green-700 font-black text-[10px] uppercase mb-3"><ShieldAlert className="w-4 h-4" /> Hasil Tersaji</div>
                  <button onClick={()=>{setResults(null); setVulnerableRoads(null); setVulnerableBuildings(null); setSteepSlopeBuildings(null); setWeatherData(null); setQuakeData(null); setEwsRecommendations([]); setNasaData([]); setNasaLandslides([]); setRainRisk(null);}} className="w-full py-2 bg-white border border-green-200 rounded-xl text-[9px] font-black text-green-600 uppercase hover:bg-green-100 transition-all">Bersihkan Hasil</button>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 relative bg-slate-100">
        <MapContainer center={[-7.36, 109.68]} zoom={11} maxBounds={[[-7.7, 109.2], [-7.0, 110.1]]} className="h-full w-full" zoomControl={false}>
          <ZoomControl position="topright" /><ScaleControl position="bottomright" /><TileLayer url={tileUrl} attribution={tileAttribution} />

          {data["peta_desa.geojson"] && (
            <GeoJSON data={data["peta_desa.geojson"]} 
              style={(f: any) => {
                if (results) {
                  const val = hotspotValueById.get(f.properties.OBJECTID) ?? 0;
                  const color = val > 10 ? "#7f1d1d" : (val > 5 ? "#dc2626" : (val > 0 ? "#f87171" : "#10b981"));
                  return { fillColor: color, fillOpacity: 0.6, color: "#fff", weight: 0.5 };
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
              onEachFeature={(f,l) => l.on('click', () => { if(activeToolRef.current==="stats") handleVillageClick(f); })} 
            />
          )}

          {vulnerableRoads && <GeoJSON data={vulnerableRoads} style={{ color: "#ef4444", weight: 5 }} />}
          {Array.isArray(nasaLandslides) && nasaLandslides.map((l, i) => (<Marker key={`land-${i}`} position={[parseFloat(l.latitude), parseFloat(l.longitude)]} icon={L.divIcon({html:'<div class="bg-purple-600 w-3 h-3 rounded-full border border-white"></div>', className:'nasa-dot'})} />))}
          {Array.isArray(nasaData) && nasaData.map((n, i) => (<Circle key={`fire-${i}`} center={[n.lat, n.lng]} radius={500} pathOptions={{color:'red', fillColor:'red', fillOpacity:0.5}} />))}
          
          {/* Weather rain markers */}
          {activeTool === "weather_risk" && Array.isArray(weatherData) && weatherData.map((loc: any, i: number) => {
            if (!loc.data) return null;
            const todayRain = loc.data.rain_sum?.[0] || 0;
            const maxRain = Math.max(...(loc.data.rain_sum || [0]));
            const color = maxRain > 50 ? "#ef4444" : (maxRain > 20 ? "#f59e0b" : (maxRain > 5 ? "#3b82f6" : "#10b981"));
            const radius = Math.max(10, Math.min(40, maxRain * 0.5));
            
            return (
              <Circle
                key={`weather-${i}`}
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
            const todayRain = loc.data.precipitation_sum?.[0] || loc.data.rain_sum?.[0] || 0;
            const todayProb = loc.data.precipitation_probability_max?.[0] || 0;
            
            // Use probability as primary indicator when rain is 0
            const displayValue = todayRain > 0 ? todayRain : Math.round(todayProb / 10);
            const color = todayProb > 80 ? "#ef4444" : (todayProb > 60 ? "#f59e0b" : (todayProb > 30 ? "#3b82f6" : "#10b981"));
            
            return (
              <Marker
                key={`weather-num-${i}`}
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
