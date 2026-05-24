"use client";
import { useEffect, useState, useCallback, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Popup, ZoomControl, useMap, ScaleControl, GeoJSON, LayersControl } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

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

function toNumber(value: any): number | null {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

function isValidLatLng(pair: { lat: number | null; lng: number | null }): pair is { lat: number; lng: number } {
  if (pair.lat === null || pair.lng === null) return false;
  if (!Number.isFinite(pair.lat) || !Number.isFinite(pair.lng)) return false;
  if (pair.lat < -90 || pair.lat > 90) return false;
  if (pair.lng < -180 || pair.lng > 180) return false;
  return true;
}

function getEwsIconFilename(type: any, description: any, icon?: any): string {
  if (icon && String(icon).includes(".svg")) return String(icon).split("/").pop() || String(icon);
  let customIcon: string | null = null;
  try {
    const meta = JSON.parse(description || "{}");
    if (meta?.icon && String(meta.icon).includes(".svg")) customIcon = String(meta.icon);
  } catch {}

  if (customIcon) return customIcon.split("/").pop() || customIcon;

  const t = String(type || "").toLowerCase();
  if (t === "flood") return "simple-water-level-station-svgrepo-com.svg";
  if (t === "landslide") return "warning-steep-slope-failure-landslide-svgrepo-com.svg";
  return "wireless-early-warning-broadcast-station-svgrepo-com.svg";
}

function getReadingsFromLive(live: any): { waterCm: number | null; vibration: number | null; tiltDeg: number | null } {
  const hist = Array.isArray(live?.history) ? live.history : [];
  const last = hist.length > 0 ? hist[hist.length - 1] : null;
  if (!last || typeof last !== "object") return { waterCm: null, vibration: null, tiltDeg: null };

  const waterCm = toNumber(last.waterCm ?? last.water_cm ?? last.water ?? last.levelCm ?? last.level_cm);
  const vibration = toNumber(last.vibration ?? last.vib ?? last.vibrationLevel);
  const tiltDeg = toNumber(last.tiltDeg ?? last.tilt_deg ?? last.tilt ?? last.slopeDeg ?? last.slope_deg);
  return { waterCm, vibration, tiltDeg };
}

function getGpsFromLive(live: any): { lat: number | null; lng: number | null; altM: number | null; sats: number | null; hdop: number | null; speedKmh: number | null } {
  const hist = Array.isArray(live?.history) ? live.history : [];
  const last = hist.length > 0 ? hist[hist.length - 1] : null;
  if (!last || typeof last !== "object") return { lat: null, lng: null, altM: null, sats: null, hdop: null, speedKmh: null };

  const g = (last.gps && typeof last.gps === "object") ? last.gps : null;

  const lat = toNumber((g?.lat ?? g?.latitude) ?? (last.lat ?? last.latitude));
  const lng = toNumber((g?.lng ?? g?.lon ?? g?.longitude) ?? (last.lng ?? last.lon ?? last.longitude));
  const altM = toNumber((g?.altM ?? g?.alt ?? g?.altitude) ?? (last.altM ?? last.alt ?? last.altitude));
  const sats = toNumber((g?.sats ?? g?.satellites) ?? (last.sats ?? last.satellites));
  const hdop = toNumber((g?.hdop ?? g?.accuracy) ?? (last.hdop ?? last.accuracy));
  const speedKmhDirect = toNumber((g?.speedKmh ?? g?.speed) ?? (last.speedKmh ?? last.speed));
  const speedMps = toNumber((g?.speedMps ?? g?.spd_mps) ?? (last.speedMps ?? last.spd_mps));
  const speedKmh = speedKmhDirect !== null ? speedKmhDirect : (speedMps !== null ? (speedMps * 3.6) : null);

  return { lat, lng, altM, sats, hdop, speedKmh };
}

function getSensorsShownFromDescription(description: any): string[] | null {
  try {
    const meta = JSON.parse(description || "{}");
    if (Array.isArray(meta?.sensorsShown) && meta.sensorsShown.length > 0) return meta.sensorsShown.map((x: any) => String(x));
  } catch {}
  return null;
}

function fmtNumber(value: any, digits = 1): string {
  const n = toNumber(value);
  if (n === null) return "-";
  const fixed = n.toFixed(digits);
  return fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed;
}

function getUpdatedAtMs(value: any): number | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  const ms = d.getTime();
  return Number.isFinite(ms) ? ms : null;
}

function getTrendTitle(type: any): string {
  const t = String(type || "").toLowerCase();
  if (t === "flood") return "Trend Ketinggian Air (cm)";
  if (t === "landslide") return "Trend Kemiringan Lereng (°)";
  if (t === "quake") return "Trend Getaran";
  return "Trend Nilai Sensor";
}

function getTrendSeries(type: any, history: any[]): Array<{ value: number }> {
  const t = String(type || "").toLowerCase();
  return (Array.isArray(history) ? history : [])
    .map((h: any): { value: number } | null => {
      const v =
        t === "flood"
          ? toNumber(h?.waterCm ?? h?.water_cm ?? h?.water ?? h?.levelCm ?? h?.level_cm ?? h?.value)
          : t === "landslide"
            ? toNumber(h?.tiltDeg ?? h?.tilt_deg ?? h?.tilt ?? h?.slopeDeg ?? h?.slope_deg ?? h?.value)
            : t === "quake"
              ? toNumber(h?.vibration ?? h?.vib ?? h?.vibrationLevel ?? h?.value)
              : toNumber(h?.value);
      return v === null ? null : { value: v };
    })
    .filter((x: { value: number } | null): x is { value: number } => x !== null);
}

const Sparkline = ({ data, color, width = 200, height = 60 }: any) => {
  if (!data || data.length < 2) return null;
  const values = data.map((d: any) => toNumber(d?.value)).filter((n: any) => n !== null) as number[];
  if (values.length < 2) return null;
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min = min - 1;
    max = max + 1;
  }
  const range = max - min || 1;
  const padding = 4;
  const usableHeight = Math.max(1, height - padding * 2);
  const points = data.map((d: any, i: any) => {
    const x = (i / (data.length - 1)) * width;
    const y = (height - padding) - ((d.value - min) / range) * usableHeight;
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <polyline fill="none" stroke={color} strokeWidth="2" points={points} />
      <path d={`M ${points} L ${width},${height} L 0,${height} Z`} fill={color} fillOpacity="0.1" />
    </svg>
  );
};

export default function DashboardMonitor({ mapTheme = "light" }: { mapTheme?: "light" | "dark" }) {
  const [devices, setDevices] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [target, setTarget] = useState<[number, number] | null>(null);
  const [petaDesa, setPetaDesa] = useState<any>(null); // Blue boundaries from Explorer
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const tileUrl =
    mapTheme === "dark"
      ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
      : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  const tileAttribution =
    mapTheme === "dark"
      ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
      : "&copy; OpenStreetMap contributors";
  const gibsDate = useMemo(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }, []);
  const gibsAttribution = '&copy; <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noreferrer">NASA GIBS</a>';
  const gibsModisTrueColorUrl = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${gibsDate}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpeg`;
  const gibsImergRainRateUrl = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/${gibsDate}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`;

  // Ambil data detail perangkat yang sedang dipilih dari list stations, gabungkan dengan live data
  const selectedDevice = useMemo(() => {
    if (!selectedId) return null;
    const station = stations.find(s => s.id === selectedId || s.sensor_code === selectedId || s.name === selectedId);
    const live = devices.find(d => d.id === selectedId || (station && d.id === station.sensor_code));
    const readings = live ? getReadingsFromLive(live) : { waterCm: null, vibration: null, tiltDeg: null };
    const gps = live ? getGpsFromLive(live) : { lat: null, lng: null, altM: null, sats: null, hdop: null, speedKmh: null };
    
    if (station) {
       const sensorsShown = (Array.isArray((station as any).sensorsShown) && (station as any).sensorsShown.length > 0)
         ? (station as any).sensorsShown
         : getSensorsShownFromDescription((station as any).description);
       return {
         id: station.name,
         sensor_code: station.sensor_code,
         description: station.description,
         icon: (station as any).icon,
         type: station.type || "unknown",
         lastValue: live ? live.lastValue : 0,
         readings,
         gps,
         sensorsShown,
         battery: live ? live.battery : 0,
         wifi: live ? live.wifi : 0,
         cpuTemp: live ? live.cpuTemp : 0,
         history: live ? live.history : [],
         snapshotUpdatedAt: live ? live.snapshotUpdatedAt : null,
         updatedAt: live ? live.updatedAt : station.updated_at
       };
    }
    return live || null;
  }, [stations, devices, selectedId]);

  const selectedLiveMeta = useMemo(() => {
    if (!selectedDevice) return { isStale: true, lastUpdatedAtMs: null as number | null, ageSec: null as number | null };
    const lastUpdatedAtMs = getUpdatedAtMs((selectedDevice as any).updatedAt);
    if (lastUpdatedAtMs === null) {
      console.log("[Monitor] Device updatedAt is null/invalid:", (selectedDevice as any).updatedAt);
      return { isStale: true, lastUpdatedAtMs: null, ageSec: null };
    }
    const ageSec = Math.max(0, Math.floor((nowMs - lastUpdatedAtMs) / 1000));
    const isStale = ageSec > 120; // Extended to 120 seconds (2 minutes)
    console.log(`[Monitor] Device: ${selectedDevice.id}, updatedAt: ${(selectedDevice as any).updatedAt}, age: ${ageSec}s, stale: ${isStale}`);
    return { isStale, lastUpdatedAtMs, ageSec };
  }, [selectedDevice, nowMs]);

  const fetchLive = useCallback(async () => {
    try {
      const liveData = await fetchJsonSafe<any[]>("/sungai/api/ews/push", []);
      setDevices(liveData);
    } catch (e) {
      console.error("Monitor Fetch Error:", e);
    }
  }, []);

  const fetchStations = useCallback(async () => {
    try {
      const stationData = await fetchJsonSafe<any[]>("/sungai/api/admin/devices", []);
      setStations(stationData);
    } catch (e) {
      console.error("Stations Fetch Error:", e);
    }
  }, []);

  useEffect(() => {
    fetchLive();
    fetchStations();
    // Load village boundaries from Explorer's source (blue style)
    fetch("/sungai/data/peta_desa.geojson", { cache: "force-cache" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setPetaDesa(data);
      })
      .catch((err) => console.error("Failed to load peta desa:", err));

    const intervalMs = process.env.NODE_ENV === "development" ? 2000 : 10000;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetchLive();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [fetchLive, fetchStations]);

  useEffect(() => {
    const intervalMs = process.env.NODE_ENV === "development" ? 15000 : 60000;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetchStations();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [fetchStations]);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const getIcon = (d: any) => {
    // Check if live data exists
    const live = devices.find(x => x.id === d.sensor_code);
    const isOffline = !live;
    const readings = live ? getReadingsFromLive(live) : { waterCm: null, vibration: null, tiltDeg: null };
    const isDanger = live
      ? (d.type === "flood"
          ? ((readings.waterCm ?? live.lastValue) > 200)
          : d.type === "landslide"
            ? ((readings.tiltDeg ?? live.lastValue) > 20 || (readings.vibration !== null && readings.vibration > 15))
            : live.lastValue > 10)
      : false;
    
    const color = isOffline ? '#94a3b8' : (isDanger ? '#ef4444' : '#10b981');
    const iconFile =
      d.type === "flood"
        ? "simple-water-level-station-svgrepo-com.svg"
        : d.type === "landslide"
          ? "warning-steep-slope-failure-landslide-svgrepo-com.svg"
          : "wireless-early-warning-broadcast-station-svgrepo-com.svg";
    
    // Check if there's a custom icon from description
    let customIcon = iconFile;
    try {
       const meta = JSON.parse(d.description || "{}");
       if (meta.icon && meta.icon.includes(".svg")) {
          // Extract filename if full path
          customIcon = meta.icon.split('/').pop();
       }
    } catch (e) {}

    const svgHtml = `
      <div style="position: relative; width: 40px; height: 50px; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.3)); ${isOffline ? 'opacity: 0.7; filter: grayscale(100%);' : ''}">
        ${!isOffline ? `
        <style>
          @keyframes ewsPulse {
            0% { transform: scale(0.9); opacity: 0.75; }
            70% { transform: scale(1.35); opacity: 0.15; }
            100% { transform: scale(0.9); opacity: 0.0; }
          }
        </style>
        ` : ''}
        <svg width="40" height="50" viewBox="0 0 40 50" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M20 0C9.096 0 0.25 8.954 0.25 20C0.25 34.25 20 49.75 20 49.75C20 49.75 39.75 34.25 39.75 20C39.75 8.954 30.904 0 20 0Z" fill="${color}"/>
          <circle cx="20" cy="20" r="14" fill="rgba(255,255,255,0.2)"/>
        </svg>
        <div style="position: absolute; top: 0; left: 0; width: 40px; height: 40px; display: flex; align-items: center; justify-content: center;">
          <img src="/sungai/svg/${customIcon}" style="width: 20px; height: 20px; filter: brightness(0) invert(1);" onError="this.src='/sungai/svg/wireless-early-warning-broadcast-station-svgrepo-com.svg'" />
        </div>
        ${isDanger && !isOffline ? '<div style="position: absolute; top: -2px; right: -2px; width: 12px; height: 12px; border-radius: 999px; background: #ef4444; border: 2px solid white;"></div><div style="position: absolute; top: -2px; right: -2px; width: 12px; height: 12px; border-radius: 999px; background: rgba(239,68,68,0.6); animation: ewsPulse 1.5s infinite; pointer-events: none;"></div>' : ''}
        ${isOffline ? '<div style="position: absolute; top: -2px; right: -2px; width: 12px; height: 12px; border-radius: 999px; background: #64748b; border: 2px solid white;"></div>' : ''}
      </div>
    `;

    return L.divIcon({ 
      className: "ews-marker-pin", 
      html: svgHtml, 
      iconSize: [40, 50], 
      iconAnchor: [20, 50],
      popupAnchor: [0, -50]
    });
  };

  const getDevicePosition = (station: any): [number, number] => {
    const live = devices.find((d: any) => d.id === station?.sensor_code);
    const gps = live ? getGpsFromLive(live) : { lat: null, lng: null };
    if (isValidLatLng(gps)) return [gps.lat, gps.lng];
    if (station && station.latitude && station.longitude) return [station.latitude, station.longitude];
    return [-7.36, 109.68];
  };

  function FlyTo({ target }: any) {
    const map = useMap();
    useEffect(() => { if (target) map.flyTo(target, 16, { duration: 1.5 }); }, [target, map]);
    return null;
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-50 font-sans absolute inset-0">
      <aside className="w-80 bg-white border-r border-slate-200 shadow-xl z-20 flex flex-col h-full overflow-hidden">
        <div className="p-5 border-b shrink-0 bg-white">
          <h2 className="font-black text-green-700 text-lg uppercase leading-none tracking-tighter">ORION LIVE</h2>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Satellite Node Tracking</p>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {!selectedId ? (
            <div className="space-y-2">
              <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2">Active Nodes</h4>
              {stations.length === 0 ? <p className="text-center p-10 text-[10px] italic opacity-40">No devices configured...</p> : 
                stations.map((s: any) => {
                  const live = devices.find(d => d.id === s.sensor_code);
                  const readings = live ? getReadingsFromLive(live) : { waterCm: null, vibration: null, tiltDeg: null };
                  const parts: string[] = [];
                  if (readings.waterCm !== null) parts.push(`AIR: ${fmtNumber(readings.waterCm)}cm`);
                  if (readings.vibration !== null) parts.push(`GETAR: ${fmtNumber(readings.vibration)}`);
                  if (readings.tiltDeg !== null) parts.push(`MIRING: ${fmtNumber(readings.tiltDeg)}°`);
                  return (
                    <button key={s.id} onClick={() => { setSelectedId(s.sensor_code); setTarget(getDevicePosition(s)); }} className="w-full text-left p-3 rounded-xl border border-slate-100 hover:border-green-500 hover:bg-green-50 transition-all mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${live ? 'bg-green-500 animate-pulse' : 'bg-slate-300'}`}></span>
                        <span className="font-black text-slate-700 text-xs uppercase">{s.name} ({s.sensor_code})</span>
                        {live && <span className="ml-auto text-[9px] font-black text-slate-400">{live.wifi} dBm</span>}
                      </div>
                      <div className="mt-2 text-[9px] font-bold text-slate-400 uppercase">
                        {live ? `${parts.length ? parts.join(" • ") : `VALUE: ${fmtNumber(live.lastValue)}`} • BAT: ${live.battery}%` : 'OFFLINE / NO SIGNAL'}
                      </div>
                    </button>
                  );
                })
              }
            </div>
          ) : (
            <div className="space-y-4 animate-in slide-in-from-right-4 duration-300">
              <button onClick={() => setSelectedId(null)} className="text-[10px] font-black text-indigo-600 uppercase flex items-center gap-1 hover:gap-2 transition-all">
                <i className="fa-solid fa-arrow-left"></i> Back to Nodes
              </button>
              
              {selectedDevice && (
                <>
                  <div className="relative h-44 w-full mb-4 overflow-hidden rounded-2xl border-2 border-white shadow-lg group">
                    {(() => {
                      // Logic untuk memilih foto secara variatif berdasarkan ID perangkat
                      const imgNum = (selectedDevice.id.charCodeAt(selectedDevice.id.length - 1) % 3) + 1;
                      let imgSrc = "/sungai/logo.png";

                      const snapshotId = selectedDevice.sensor_code || selectedId || selectedDevice.id;
                      if (selectedDevice.snapshotUpdatedAt && snapshotId) {
                        const ts = new Date(selectedDevice.snapshotUpdatedAt).getTime();
                        imgSrc = `/sungai/api/ews/snapshot?id=${encodeURIComponent(snapshotId)}&t=${ts}`;
                      } else
                      
                      if (selectedDevice.type === 'flood') {
                        imgSrc = `/sungai/flood${imgNum}.jpg`;
                      } else if (selectedDevice.type === 'landslide') {
                        // Memperhitungkan typo 'lanslide1.jpg' pada file pertama
                        imgSrc = imgNum === 1 ? "/sungai/lanslide1.jpg" : `/sungai/landslide${imgNum}.jpg`;
                      } else {
                        imgSrc = "/sungai/earthquake1.jpg";
                      }

                      return (
                        <img 
                          src={imgSrc} 
                          alt={`EWS ${selectedDevice.type}`}
                          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                          onError={(e: any) => { e.target.src = "/sungai/orion-dark.jpg"; }}
                        />
                      );
                    })()}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent"></div>
                    <div className="absolute bottom-3 left-3 right-3 flex justify-between items-end">
                      <div>
                        <p className="text-[7px] font-black text-indigo-400 uppercase tracking-[0.2em] leading-none mb-1">Station Photo</p>
                        <p className="text-[10px] font-black text-white uppercase truncate w-40">{selectedDevice.id}</p>
                      </div>
                      <div className="flex items-center gap-1.5 bg-green-500/20 backdrop-blur-md border border-green-500/50 px-2 py-1 rounded-full">
                        <div className={`w-1.5 h-1.5 rounded-full ${selectedLiveMeta.isStale ? "bg-amber-400" : "bg-green-500"} ${selectedLiveMeta.isStale ? "" : "animate-pulse"}`}></div>
                        <span className={`text-[7px] font-black uppercase ${selectedLiveMeta.isStale ? "text-amber-300" : "text-green-400"}`}>
                          {selectedLiveMeta.isStale ? "Stale" : "Live"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl shadow-lg text-white bg-gradient-to-br from-indigo-700 to-blue-700 space-y-3">
                    <div className="flex justify-between items-start">
                      <div><h3 className="font-black text-sm uppercase leading-none">{selectedDevice.id}</h3><p className="text-[9px] font-bold opacity-80 mt-1 uppercase italic">{selectedDevice.type}</p></div>
                      <div className="w-10 h-10 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center">
                        <img
                          src={`/sungai/svg/${getEwsIconFilename(selectedDevice.type, selectedDevice.description, selectedDevice.icon)}`}
                          className="w-5 h-5 drop-shadow-sm"
                          style={{ filter: "brightness(0) invert(1)" }}
                          onError={(e: any) => { e.currentTarget.src = "/sungai/svg/wireless-early-warning-broadcast-station-svgrepo-com.svg"; }}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-white/20 pt-3">
                      {(selectedDevice.sensorsShown
                        ? selectedDevice.sensorsShown.includes("water")
                        : (toNumber(selectedDevice.readings?.waterCm) !== null || (String(selectedDevice.type || "").toLowerCase() === "flood" && toNumber(selectedDevice.lastValue) !== null))) && (
                        <div className="bg-white/10 p-2 rounded-lg text-center">
                          <p className="text-[7px] uppercase font-black opacity-70 mb-1">Ketinggian Air</p>
                          <p className="text-sm font-black">
                            {toNumber(selectedDevice.readings?.waterCm) !== null
                              ? `${fmtNumber(selectedDevice.readings?.waterCm)} cm`
                              : `${fmtNumber(selectedDevice.lastValue)} cm`}
                          </p>
                        </div>
                      )}
                      {(selectedDevice.sensorsShown ? selectedDevice.sensorsShown.includes("vibration") : toNumber(selectedDevice.readings?.vibration) !== null) && (
                        <div className="bg-white/10 p-2 rounded-lg text-center">
                          <p className="text-[7px] uppercase font-black opacity-70 mb-1">Getaran</p>
                          <p className="text-sm font-black">{toNumber(selectedDevice.readings?.vibration) !== null ? fmtNumber(selectedDevice.readings?.vibration) : "-"}</p>
                        </div>
                      )}
                      {(selectedDevice.sensorsShown ? selectedDevice.sensorsShown.includes("tilt") : toNumber(selectedDevice.readings?.tiltDeg) !== null) && (
                        <div className="bg-white/10 p-2 rounded-lg text-center">
                          <p className="text-[7px] uppercase font-black opacity-70 mb-1">Kemiringan</p>
                          <p className="text-sm font-black">{toNumber(selectedDevice.readings?.tiltDeg) !== null ? `${fmtNumber(selectedDevice.readings?.tiltDeg)}°` : "-"}</p>
                        </div>
                      )}
                      <div className="bg-white/10 p-2 rounded-lg text-center">
                        <p className="text-[7px] uppercase font-black opacity-70 mb-1">Battery</p>
                        <p className="text-sm font-black">{selectedDevice.battery}%</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[9px] font-bold text-white/70 border-t border-white/20 pt-3">
                      <span className="uppercase tracking-widest">{selectedDevice.sensor_code}</span>
                      <span className="uppercase tracking-widest">
                        {selectedLiveMeta.ageSec !== null ? `Update ${selectedLiveMeta.ageSec}s` : "Update -"}
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const showGps = selectedDevice.sensorsShown ? selectedDevice.sensorsShown.includes("gps") : (toNumber(selectedDevice.gps?.lat) !== null && toNumber(selectedDevice.gps?.lng) !== null);
                    if (!showGps) return null;
                    return (
                      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
                        <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2">GPS</h4>
                        <div className="space-y-2">
                          <div className="flex justify-between items-center gap-3">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-500 text-[10px]"><i className="fa-solid fa-location-crosshairs"></i></div>
                              <div>
                                <p className="text-[7px] font-black text-slate-400 uppercase leading-none">Koordinat</p>
                                <p className="text-[10px] font-mono font-bold text-slate-700">
                                  {toNumber(selectedDevice.gps?.lat) !== null && toNumber(selectedDevice.gps?.lng) !== null
                                    ? `${fmtNumber(selectedDevice.gps?.lat, 6)}, ${fmtNumber(selectedDevice.gps?.lng, 6)}`
                                    : "-"}
                                </p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="text-[7px] font-black text-slate-400 uppercase leading-none">Satelit</p>
                              <p className="text-[10px] font-black text-slate-700">{toNumber(selectedDevice.gps?.sats) !== null ? fmtNumber(selectedDevice.gps?.sats, 0) : "-"}</p>
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-3">
                            <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 text-center">
                              <p className="text-[7px] font-black text-slate-400 uppercase">Alt</p>
                              <p className="text-[10px] font-black text-slate-700">{toNumber(selectedDevice.gps?.altM) !== null ? `${fmtNumber(selectedDevice.gps?.altM)} m` : "-"}</p>
                            </div>
                            <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 text-center">
                              <p className="text-[7px] font-black text-slate-400 uppercase">HDOP</p>
                              <p className="text-[10px] font-black text-slate-700">{toNumber(selectedDevice.gps?.hdop) !== null ? fmtNumber(selectedDevice.gps?.hdop, 1) : "-"}</p>
                            </div>
                            <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 text-center">
                              <p className="text-[7px] font-black text-slate-400 uppercase">Speed</p>
                              <p className="text-[10px] font-black text-slate-700">{toNumber(selectedDevice.gps?.speedKmh) !== null ? `${fmtNumber(selectedDevice.gps?.speedKmh)} km/h` : "-"}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b pb-2">System Diagnostics</h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center text-blue-500 text-[10px]"><i className="fa-solid fa-wifi"></i></div>
                        <div><p className="text-[7px] font-black text-slate-400 uppercase leading-none">Signal</p><p className="text-[10px] font-black text-slate-700">{selectedDevice.wifi} dBm</p></div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-orange-50 flex items-center justify-center text-orange-500 text-[10px]"><i className="fa-solid fa-microchip"></i></div>
                        <div><p className="text-[7px] font-black text-slate-400 uppercase leading-none">Temp</p><p className="text-[10px] font-black text-slate-700">{selectedDevice.cpuTemp}°C</p></div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">{getTrendTitle(selectedDevice.type)}</h4>
                    <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 h-20 flex items-center">
                      {(() => {
                        const series = getTrendSeries(selectedDevice.type, selectedDevice.history || []);
                        if (series.length < 2) {
                          return (
                            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest px-2 leading-snug">
                              Menunggu data...
                              <div className="mt-1 text-[9px] tracking-wider font-black">
                                {selectedLiveMeta.isStale 
                                  ? `Status: STALE (${selectedLiveMeta.ageSec ? `${selectedLiveMeta.ageSec}s lalu` : "tidak ada data"})` 
                                  : `Status: LIVE (menunggu ${2 - series.length} sampel lagi)`}
                              </div>
                            </div>
                          );
                        }
                        return <Sparkline data={series} color="#6366f1" />;
                      })()}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 relative h-full">
        <MapContainer center={[-7.36, 109.68]} zoom={11} maxBounds={[[-7.7, 109.2], [-7.0, 110.1]]} className="h-full w-full" zoomControl={false}>
          <ZoomControl position="topright" /><ScaleControl position="bottomright" />
          <TileLayer url={tileUrl} attribution={tileAttribution} />
          <FlyTo target={target} />
          {/* Village boundaries from Explorer (neutral slate gray, thin, non-intrusive) */}
          {petaDesa && (
            <GeoJSON
              data={petaDesa}
              style={() => ({ color: "#94a3b8", weight: 1, opacity: 0.5, fillOpacity: 0, fillColor: "#94a3b8" } as any)}
              onEachFeature={(feature: any, layer: any) => {
                if (feature.properties?.Nama_Desa_) {
                  layer.bindTooltip(feature.properties.Nama_Desa_, { sticky: true, className: "text-[9px] font-bold" });
                }
              }}
            />
          )}
          {stations.map((s: any) => (
            <Marker key={s.id} position={getDevicePosition(s)} icon={getIcon(s)} eventHandlers={{ click: () => { setSelectedId(s.sensor_code); setTarget(getDevicePosition(s)); } }}>
              <Popup><div className="text-[10px] font-black uppercase">{s.name} ({s.sensor_code})</div></Popup>
            </Marker>
          ))}
          <LayersControl position="topleft">
            <LayersControl.Overlay name={`NASA GIBS: True Color (${gibsDate})`}>
              <TileLayer url={gibsModisTrueColorUrl} attribution={gibsAttribution} opacity={0.9} crossOrigin maxZoom={18} maxNativeZoom={9} />
            </LayersControl.Overlay>
            <LayersControl.Overlay name={`NASA GIBS: Curah Hujan IMERG (${gibsDate})`}>
              <TileLayer url={gibsImergRainRateUrl} attribution={gibsAttribution} opacity={0.6} crossOrigin maxZoom={18} maxNativeZoom={6} />
            </LayersControl.Overlay>
          </LayersControl>
        </MapContainer>
      </main>
    </div>
  );
}
