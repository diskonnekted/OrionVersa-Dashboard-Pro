"use client";
import { useEffect, useMemo, useState, useCallback, useRef, type FormEvent } from "react";
import { fetchJsonSafe as fetchJsonSafeShared } from "@/lib/fetchJsonSafe";
import { DISASTER_YEARS } from "@/lib/constants";
import { 
  MapContainer, TileLayer, Marker, Popup, ZoomControl, ScaleControl, 
  GeoJSON, useMapEvents, useMap, Polyline, Polygon 
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { AlertTriangle, BellRing, ShieldAlert, Wifi, Database as DatabaseIcon, Loader2, Info, LayoutGrid, CheckCircle2, Trash2, RefreshCcw, Radio, MapPin, Plus, Save, X, Edit, MousePointer2, Square, GitCommit, HelpCircle } from "lucide-react";
import { useRouter } from "next/navigation";

async function fetchJsonSafe<T>(url: string, fallback: T): Promise<T> {
  return fetchJsonSafeShared(url, fallback, { cacheBust: true, noStore: true });
}

// Helper for marker icons
const createMarkerIcon = (color: string, icon: string) => {
  const isSvg = icon.includes(".svg") || icon.includes("/");
  const content = isSvg 
    ? `<img src="${icon}" style="width:16px;height:16px;filter:brightness(0) invert(1);" />`
    : `<i class="fa-solid ${icon}"></i>`;

  return L.divIcon({
    className: "admin-marker-icon",
    html: `<div style="background-color:${color};width:28px;height:28px;border-radius:50%;border:2px solid white;display:flex;align-items:center;justify-content:center;color:white;box-shadow:0 2px 8px rgba(0,0,0,0.3);">${content}</div>`,
    iconSize: [28, 28], iconAnchor: [14, 14]
  });
};

// Drawing Component
function DrawingHandler({ active, type, onAddPoint, points, onFinish }: any) {
  useMapEvents({
    click(e) { if (active) onAddPoint(e.latlng.lat, e.latlng.lng); },
    dblclick() { if (active) onFinish(); }
  });
  return null;
}

// FlyTo Component
function FlyTo({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => { if (target) map.flyTo(target, 16, { duration: 1.5 }); }, [target, map]);
  return null;
}

const REGION_DATA: Record<string, string[]> = {
  "Banjarnegara": ["Ampelsari", "Argasoka", "Karangtengah", "Krandegan", "Kutabanjarnegara", "Parakancanggah", "Semarang", "Sokanandi"],
  "Bawang": ["Bandingan", "Bawang", "Binorong", "Blambangan", "Joho", "Kebondalem", "Masaran", "Wanadri"],
  "Karangkobar": ["Ambal", "Binangun", "Jatiteken", "Karangkobar", "Leksana", "Pagentan", "Pasiraman", "Sampang"],
  "Madukara": ["Bantarwaru", "Clapar", "Gumiwang", "Kutayasa", "Madukara", "Pagelak", "Pekauman", "Talunamba"],
  "Pagentan": ["Aribaya", "Gumingsir", "Kalitlaga", "Karangnangka", "Kasinoman", "Nagadira", "Pagentan", "Plumbungan"],
  "Purwanegara": ["Gumiwang", "Kaliajir", "Karanganyar", "Mertasari", "Pucungbedug", "Purwanegara", "Smeru"],
  "Susukan": ["Bumiagung", "Gumelem Kulon", "Gumelem Wetan", "Kemranggon", "Susukan"]
};

const DISASTER_MAP: Record<string, { color: string, icon: string }> = {
  "Longsor": { color: "#a855f7", icon: "fa-hill-rockslide" },
  "Banjir": { color: "#3b82f6", icon: "fa-house-flood-water" },
  "Kebakaran": { color: "#ef4444", icon: "fa-fire" },
  "Angin Kencang": { color: "#06b6d4", icon: "fa-wind" },
  "Gempa Bumi": { color: "#f59e0b", icon: "fa-house-crack" }
};

type LatLng = [number, number];
type DeviceLinkStyle = "curve" | "straight" | "dashed";

function toNumber(value: any): number | null {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : null;
}

function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const dLat = lat2 - lat1;
  const dLng = toRad(b[1] - a[1]);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function computeMstEdges(nodes: Array<{ id: any; latitude: any; longitude: any }>) {
  const pts = nodes
    .map((n) => {
      const lat = toNumber(n.latitude);
      const lng = toNumber(n.longitude);
      if (lat === null || lng === null) return null;
      return { id: String(n.id), lat, lng };
    })
    .filter(Boolean) as Array<{ id: string; lat: number; lng: number }>;

  if (pts.length < 2) return [];

  const visited = new Set<string>();
  const edges: Array<{ a: typeof pts[number]; b: typeof pts[number]; dist: number }> = [];

  visited.add(pts[0].id);
  while (visited.size < pts.length) {
    let best: { a: typeof pts[number]; b: typeof pts[number]; dist: number } | null = null;
    for (const a of pts) {
      if (!visited.has(a.id)) continue;
      for (const b of pts) {
        if (visited.has(b.id)) continue;
        const dist = haversineMeters([a.lat, a.lng], [b.lat, b.lng]);
        if (!best || dist < best.dist) best = { a, b, dist };
      }
    }
    if (!best) break;
    edges.push(best);
    visited.add(best.b.id);
  }

  return edges;
}

function buildCurvedPositions(a: LatLng, b: LatLng, segments = 24): LatLng[] {
  const [lat1, lng1] = a;
  const [lat2, lng2] = b;
  const mx = (lng1 + lng2) / 2;
  const my = (lat1 + lat2) / 2;
  const dx = lng2 - lng1;
  const dy = lat2 - lat1;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d;
  const ny = dx / d;
  const sign = dx >= 0 ? 1 : -1;
  const offset = Math.min(0.06, Math.max(0.004, d * 0.25));
  const cx = mx + nx * offset * sign;
  const cy = my + ny * offset * sign;

  const out: LatLng[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    const x = inv * inv * lng1 + 2 * inv * t * cx + t * t * lng2;
    const y = inv * inv * lat1 + 2 * inv * t * cy + t * t * lat2;
    out.push([y, x]);
  }
  return out;
}

export default function DashboardAdmin({ mapTheme = "light" }: { mapTheme?: "light" | "dark" }) {
  const [activeTab, setActiveTab] = useState<"reports" | "devices" | "features" | "analysis">("reports");
  const [reports, setReports] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [features, setFeatures] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [drawingPoints, setDrawingPoints] = useState<[number, number][]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [villageGeo, setVillageGeo] = useState(null);
  const [pulse, setPulse] = useState(true);
  const [mapTarget, setMapTarget] = useState<[number, number] | null>(null);
  const [user, setUser] = useState<any>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [showDeviceLinks, setShowDeviceLinks] = useState(true);
  const [deviceLinkStyle, setDeviceLinkStyle] = useState<DeviceLinkStyle>("curve");
  const tileUrl =
    mapTheme === "dark"
      ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
      : "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  const tileAttribution =
    mapTheme === "dark"
      ? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
      : "&copy; OpenStreetMap contributors";

  useEffect(() => {
    fetch("/sungai/api/auth/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d) => {
        setUser(d?.user ?? null);
        setAuthChecked(true);
        if (d?.user?.role === "ADMIN") loadData();
      })
      .catch(() => setAuthChecked(true));
    fetch("/sungai/data/peta_desa.geojson").then(r=>r.json()).then(d=>setVillageGeo(d));
    const intv = setInterval(() => setPulse(p => !p), 800);
    return () => clearInterval(intv);
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await fetch("/sungai/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError(data?.error || "Login gagal");
        return;
      }
      if (data?.user?.role !== "ADMIN") {
        setLoginError("Akun ini tidak memiliki akses admin");
        return;
      }
      setUser(data.user);
      setLoginForm({ username: "", password: "" });
      loadData();
    } catch {
      setLoginError("Tidak bisa menghubungi server");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/sungai/api/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    setReports([]);
    setDevices([]);
    setFeatures([]);
  };

  const isAdmin = user?.role === "ADMIN";
  const canVerify = user?.role === "ADMIN" || user?.role === "KEPALA";

  const loadData = async () => {
    setLoading(true);
    try {
      const [reportsData, rawDevices, featuresData] = await Promise.all([
        fetchJsonSafe<any[]>("/sungai/api/reports", []),
        fetchJsonSafe<any[]>("/sungai/api/admin/devices", []),
        fetchJsonSafe<any[]>("/sungai/api/admin/features", []),
      ]);
      setReports(reportsData);
      setDevices(rawDevices.map((d: any) => {
        try {
          // Coba parse description sebagai JSON untuk metadata tambahan
          const meta = JSON.parse(d.description);
          if (typeof meta === 'object') {
             return { ...d, ...meta, description: meta.desc || d.description }; 
          }
          return d;
        } catch (e) { return d; }
      }));
      setFeatures(featuresData);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const updateVerif = (reportId: any, field: any) => {
    const updated = reports.map(r => {
      if (r.id === reportId) {
        const newVerif = { ...r.verif, [field]: !r.verif[field] };
        return { ...r, verif: newVerif, status: 'Proses Validasi' };
      }
      return r;
    });
    setReports(updated);
    if (selected?.id === reportId) setSelected(updated.find((r: any) => r.id === reportId));
  };

  const markAsValid = async (reportId: any) => {
    const target = reports.find(r => r.id === reportId);
    const res = await fetch("/sungai/api/reports", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...target, status: 'Ditangani', isValidated: true })
    });
    if (res.ok) { loadData(); setSelected(null); }
  };

  const deleteReport = async (reportId: any) => {
    if(!confirm("Hapus laporan?")) return;
    await fetch(`/sungai/api/reports?id=${reportId}`, { method: "DELETE" });
    loadData(); setSelected(null);
  };

  const handleDelete = async (id: any) => {
    if (!confirm("Hapus data?")) return;
    const endpoint = activeTab === "devices" ? "/sungai/api/admin/devices" : "/sungai/api/admin/features";
    await fetch(`${endpoint}?id=${id}`, { method: "DELETE" });
    loadData();
    setSelected(null);
  };

  const startCreate = () => {
    setIsEditing(true); setSelected(null); setDrawingPoints([]);
    if (activeTab === "reports") {
      setFormData({ name: "ADMIN", type: "Longsor", district: "Banjarnegara", village: "", address: "", desc: "" });
      return;
    }
    if (activeTab === "devices") {
      setFormData({
        name: "",
        location: "",
        sensor_code: "",
        is_ews: true,
        type: "Longsor",
        status: "aktif",
        icon: "/sungai/svg/wireless-early-warning-broadcast-station-svgrepo-com.svg",
        color: "#10b981",
        description: "",
        sensorsShown: undefined,
      });
      return;
    }
    setFormData({ name: "", type: "Point", category: "tempat" });
  };

  const startEdit = (item: any) => {
    setIsEditing(true);
    setSelected(item);
    if (activeTab === "features") {
      const geom = JSON.parse(item.geometry);
      setDrawingPoints(item.type === "Point" ? [[geom.coordinates[1], geom.coordinates[0]]] : geom.coordinates.map((c: any) => [c[1], c[0]]));
    } else if (activeTab === "devices") {
      setDrawingPoints([[item.latitude, item.longitude]]);
    }
    setFormData({ ...item });
  };

  const [formData, setFormData] = useState<any>({});
  const isEwsSelected = formData?.is_ews !== false;

  const generateSerial = () => {
    const type = formData.type || "Longsor";
    const prefix = type === "Banjir" ? "EWS-BJR" : type === "Longsor" ? "EWS-LGS" : type === "Gempa Bumi" ? "EWS-GMP" : type === "CCTV" ? "EWS-CAM" : "EWS-GEN";
    const random = Math.floor(100 + Math.random() * 900); // 3 digit random
    setFormData({...formData, sensor_code: `${prefix}-${random}`});
  };

  const downloadFirmware = async () => {
    const type = formData.type;
    let file = "";
    if (type === "Banjir") file = "ews_banjir_esp32.ino";
    else if (type === "Longsor") {
      const sensors = Array.isArray((formData as any).sensorsShown) ? (formData as any).sensorsShown : [];
      file = sensors.includes("gps") ? "ews_longsor_gps_esp32devkit30pin.ino" : "ews_longsor_esp32wrover.ino";
    }
    else if (type === "Gempa Bumi") file = "ews_gempa_esp8266/ews_gempa_esp8266.ino";
    else if (type === "CCTV") file = "ews_cctv_esp32cam.ino";
    
    if (!file) {
      alert("Firmware belum tersedia untuk tipe perangkat ini.");
      return;
    }

    try {
      const res = await fetch(`/sungai/firmware/${file}`);
      if (!res.ok) throw new Error("File firmware tidak ditemukan");
      let text = await res.text();
      
      const serverUrl = type === "CCTV"
        ? `${window.location.origin}/sungai/api/ews/snapshot`
        : `${window.location.origin}/sungai/api/ews/push`;
      const sensorCode = formData.sensor_code || "EWS-XXX-000";
      text = text.split("{{SENSOR_CODE}}").join(sensorCode);
      text = text.split("{{SERVER_URL}}").join(serverUrl);
      
      // Trigger download
      const blob = new Blob([text], { type: "text/plain" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${formData.sensor_code || "firmware"}.ino`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (e) {
      alert("Gagal mendownload firmware: " + e);
    }
  };

  const handleSave = async (e: any) => {
    e.preventDefault();
    
    if (drawingPoints.length === 0) {
      alert("⚠️ Tentukan lokasi di peta terlebih dahulu!\n\n1. Klik tombol '📍 Tentukan Lokasi'\n2. Klik di peta\n3. Marker ungu akan muncul\n4. Klik SIMPAN");
      return;
    }
    
    console.log("Starting save...", { formData, drawingPoints });
    setLoading(true);
    
    try {
      const endpoint = activeTab === "reports" ? "/sungai/api/reports" : (activeTab === "devices" ? "/sungai/api/admin/devices" : "/sungai/api/admin/features");
      const payload = { ...formData, lat: drawingPoints[0]?.[0], lng: drawingPoints[0]?.[1] };
      if (activeTab === "features") payload.geometry = JSON.stringify({ type: formData.type, coordinates: drawingPoints.map((p:any)=>[p[1],p[0]]) });
      if (activeTab === "devices") {
        if (!formData.name || String(formData.name).trim().length === 0) {
          alert("Nama perangkat wajib diisi.");
          return;
        }
        if (!formData.sensor_code || String(formData.sensor_code).trim().length === 0) {
          alert("Nomor seri / kode wajib diisi.");
          return;
        }
        payload.latitude = drawingPoints[0][0];
        payload.longitude = drawingPoints[0][1];
        payload.description = JSON.stringify({
          desc: formData.description || "",
          icon: formData.icon,
          color: formData.color,
          is_ews: formData.is_ews,
          sensorsShown: formData.sensorsShown
        });
      }

      console.log("Sending POST to:", endpoint, payload);
      
      const res = await fetch(endpoint, { 
        method: "POST", 
        headers: { "Content-Type": "application/json" }, 
        body: JSON.stringify(payload) 
      });
      
      console.log("Response status:", res.status);
      
      if (!res.ok) {
        let msg = `Gagal menyimpan (HTTP ${res.status})`;
        try {
          const contentType = res.headers.get("content-type") || "";
          if (contentType.includes("json")) {
            const json = await res.json();
            if (json?.error) msg = String(json.error);
          }
        } catch {}
        alert(msg);
        return;
      }
      
      const savedData = await res.json();
      console.log("Saved successfully:", savedData);
      
      setIsEditing(false);
      setDrawingPoints([]);
      setFormData(null);
      loadData();
      setSelected(null);
      
      alert("✅ Data berhasil disimpan!");
    } catch (e: any) { 
      console.error("Save error:", e);
      alert("Error saving: " + (e?.message || "Unknown error"));
    } finally {
      console.log("Save completed, setting loading to false");
      setLoading(false);
    }
  };

  const LAYERS = [
    { id: "desa", name: "Batas Desa" }, { id: "sungai_lokal", name: "Hidrologi" }, { id: "jalan_all", name: "Transportasi" },
    { id: "bangunan", name: "Infrastruktur" }, { id: "natural", name: "Lingkungan" }, { id: "tempat", name: "Informasi" }, { id: "bencana", name: "Riwayat Bencana" }
  ];

  const ICON_PICKER = [
    { id: "fa-location-dot", label: "Marker" }, { id: "fa-house", label: "Rumah" }, { id: "fa-building", label: "Gedung" },
    { id: "fa-hospital", label: "RS/Klinik" }, { id: "fa-school", label: "Sekolah" }, { id: "fa-mosque", label: "Masjid" },
    { id: "fa-bridge", label: "Jembatan" }, { id: "fa-road", label: "Jalan" }, { id: "fa-water", label: "Air/Sungai" },
    { id: "fa-triangle-exclamation", label: "Bahaya" }, { id: "fa-fire", label: "Api" }, { id: "fa-flag", label: "Titik Penting" },
    
    // SVG Icons
    { id: "/sungai/svg/abducted-man-svgrepo-com.svg", label: "Orang Hilang/Culikan" },
    { id: "/sungai/svg/aid-svgrepo-com.svg", label: "Bantuan/Logistik" },
    { id: "/sungai/svg/atm-svgrepo-com.svg", label: "ATM/Bank" },
    { id: "/sungai/svg/automatic-monitoring-station-svgrepo-com.svg", label: "Monitoring/CCTV" },
    { id: "/sungai/svg/biohazard-solid-full.svg", label: "Bahaya Biologis" },
    { id: "/sungai/svg/clinic-medical-svgrepo-com.svg", label: "Klinik Medis" },
    { id: "/sungai/svg/cloud-bolt-solid-full.svg", label: "Petir/Cuaca Buruk" },
    { id: "/sungai/svg/crossing-road-caution-svgrepo-com.svg", label: "Hati-hati Jalan" },
    { id: "/sungai/svg/danger-zone-svgrepo-com.svg", label: "Zona Bahaya" },
    { id: "/sungai/svg/data-collection-svgrepo-com.svg", label: "Data Center/Server" },
    { id: "/sungai/svg/disaster-svgrepo-com.svg", label: "Bencana Alam" },
    { id: "/sungai/svg/disaster-water-point-svgrepo-com.svg", label: "Titik Air Bencana" },
    { id: "/sungai/svg/earthquake-svgrepo-com.svg", label: "Gempa Bumi" },
    { id: "/sungai/svg/emergency-kit-svgrepo-com.svg", label: "P3K/Darurat" },
    { id: "/sungai/svg/fire-svgrepo-com.svg", label: "Pemadam Kebakaran" },
    { id: "/sungai/svg/flood-svgrepo-com.svg", label: "Banjir" },
    { id: "/sungai/svg/fuel-gas-station-svgrepo-com.svg", label: "SPBU/Bahan Bakar" },
    { id: "/sungai/svg/hill-avalanche-solid-full.svg", label: "Longsor Salju/Tanah" },
    { id: "/sungai/svg/hill-rockslide-solid-full.svg", label: "Batu Jatuh" },
    { id: "/sungai/svg/hospital-svgrepo-com.svg", label: "Rumah Sakit" },
    { id: "/sungai/svg/hotel-man-1-svgrepo-com.svg", label: "Penginapan/Posko" },
    { id: "/sungai/svg/house-chimney-crack-solid-full.svg", label: "Rumah Rusak" },
    { id: "/sungai/svg/house-flood-water-solid-full.svg", label: "Rumah Terendam" },
    { id: "/sungai/svg/internet-3-svgrepo-com.svg", label: "Internet/Router" },
    { id: "/sungai/svg/irrigation-area-svgrepo-com.svg", label: "Irigasi" },
    { id: "/sungai/svg/lake-svgrepo-com.svg", label: "Danau" },
    { id: "/sungai/svg/landslide-svgrepo-com.svg", label: "Tanah Longsor" },
    { id: "/sungai/svg/large-scale-livestock-and-poultry-farms-svgrepo-com.svg", label: "Peternakan" },
    { id: "/sungai/svg/mosque-svgrepo-com.svg", label: "Masjid" },
    { id: "/sungai/svg/outline-of-residential-places-svgrepo-com.svg", label: "Pemukiman" },
    { id: "/sungai/svg/parking-svgrepo-com.svg", label: "Parkir" },
    { id: "/sungai/svg/person-drowning-solid-full.svg", label: "Orang Tenggelam" },
    { id: "/sungai/svg/place-svgrepo-com.svg", label: "Command Center/Markas" },
    { id: "/sungai/svg/pond-dam-project-svgrepo-com.svg", label: "Proyek Bendungan" },
    { id: "/sungai/svg/radiation-solid-full.svg", label: "Radiasi" },
    { id: "/sungai/svg/resettlement-point-svgrepo-com.svg", label: "Titik Pengungsian" },
    { id: "/sungai/svg/restaurant-svgrepo-com.svg", label: "Dapur Umum/Restoran" },
    { id: "/sungai/svg/simple-water-level-station-svgrepo-com.svg", label: "Pos Duga Air" },
    { id: "/sungai/svg/sluice-svgrepo-com.svg", label: "Pintu Air" },
    { id: "/sungai/svg/street-light-svgrepo-com.svg", label: "Lampu Jalan" },
    { id: "/sungai/svg/the-dam-svgrepo-com.svg", label: "Bendungan Besar" },
    { id: "/sungai/svg/tower-transmissions-svgrepo-com.svg", label: "Sutet/Transmisi" },
    { id: "/sungai/svg/tower-with-signal-svgrepo-com.svg", label: "Tower Sinyal/LoRa" },
    { id: "/sungai/svg/traffic-sign-bold-svgrepo-com.svg", label: "Rambu Lalu Lintas" },
    { id: "/sungai/svg/transfer-route-svgrepo-com.svg", label: "Jalur Evakuasi" },
    { id: "/sungai/svg/volcano-svgrepo-com.svg", label: "Gunung Berapi" },
    { id: "/sungai/svg/warning-steep-slope-failure-landslide-svgrepo-com.svg", label: "Peringatan Longsor" },
    { id: "/sungai/svg/water-level-station-svgrepo-com.svg", label: "Stasiun TMA" },
    { id: "/sungai/svg/wind-solid-full.svg", label: "Angin Kencang" },
    { id: "/sungai/svg/wireless-early-warning-broadcast-station-svgrepo-com.svg", label: "EWS Broadcast" }
  ];

  const COLOR_PICKER = [
    { id: "#ef4444", label: "Merah" }, { id: "#3b82f6", label: "Biru" }, { id: "#10b981", label: "Hijau" },
    { id: "#8b5cf6", label: "Ungu" }, { id: "#f59e0b", label: "Oranye" }, { id: "#1e293b", label: "Hitam" }
  ];

  const deviceLinkEdges = useMemo(() => {
    if (activeTab !== "devices" || !showDeviceLinks) return [];
    return computeMstEdges(devices);
  }, [activeTab, devices, showDeviceLinks]);

  if (!authChecked) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100">
        <p className="text-sm text-slate-500">Memeriksa sesi…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-100 p-4">
        <form onSubmit={handleLogin} className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Admin Login</h2>
          <p className="mt-1 text-xs text-slate-500">Panel admin dilindungi password.</p>
          <label className="mt-4 block text-xs font-semibold text-slate-700" htmlFor="admin-username">Username</label>
          <input id="admin-username" value={loginForm.username} onChange={(e) => setLoginForm((f) => ({ ...f, username: e.target.value }))} autoComplete="username" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          <label className="mt-3 block text-xs font-semibold text-slate-700" htmlFor="admin-password">Password</label>
          <input id="admin-password" type="password" value={loginForm.password} onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))} autoComplete="current-password" className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
          {loginError && <p className="mt-3 text-xs text-red-600">{loginError}</p>}
          <button type="submit" disabled={loginLoading} className="mt-4 w-full rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {loginLoading ? "Masuk…" : "Masuk"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full bg-slate-100 font-sans overflow-hidden absolute inset-0">
      <aside className="w-[450px] bg-white border-r flex flex-col shadow-xl z-20 h-full overflow-hidden">
        <div className="bg-slate-900 p-4 text-white shrink-0">
          <div className="flex justify-between items-center mb-4">
            <div><h2 className="font-black text-lg">ADMIN PANEL</h2><p className="text-[9px] opacity-50 uppercase tracking-widest">{user?.name} ({user?.role})</p></div>
            <button onClick={handleLogout} className="text-[9px] font-black bg-red-600 px-2 py-1 rounded">LOGOUT</button>
          </div>
          <div className="flex bg-white/5 p-1 rounded-xl gap-1">
            {[{ id: "reports", label: "Reports" }, { id: "devices", label: "Devices" }, { id: "features", label: "Map Data" }].map(tab => (
              <button key={tab.id} onClick={() => { setActiveTab(tab.id as any); setSelected(null); setIsEditing(false); }} className={`flex-1 py-2 rounded-lg text-[10px] font-black uppercase transition-all ${activeTab===tab.id ? "bg-indigo-600 text-white" : "text-slate-400"}`}>{tab.label}</button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col relative overflow-hidden bg-white">
          {!isEditing ? (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="p-4 border-b flex justify-between items-center bg-slate-50 shrink-0">
                <span className="text-[10px] font-black text-slate-500 uppercase">{activeTab} ({activeTab === "reports" ? reports.length : (activeTab === "devices" ? devices.length : features.length)})</span>
                <div className="flex items-center gap-2">
                  {activeTab === "devices" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowDeviceLinks((v) => !v)}
                        className={`px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase border transition-all ${showDeviceLinks ? "bg-red-50 text-red-700 border-red-200" : "bg-white text-slate-500 border-slate-200"}`}
                      >
                        Link: {showDeviceLinks ? "On" : "Off"}
                      </button>
                      <select
                        value={deviceLinkStyle}
                        onChange={(e) => setDeviceLinkStyle(e.target.value as DeviceLinkStyle)}
                        className="px-2.5 py-1.5 rounded-lg text-[9px] font-black uppercase border border-slate-200 bg-white text-slate-600"
                        disabled={!showDeviceLinks}
                      >
                        <option value="curve">Lengkung</option>
                        <option value="straight">Lurus</option>
                        <option value="dashed">Patah-patah</option>
                      </select>
                    </>
                  )}
                  {isAdmin && <button onClick={startCreate} className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-[10px] font-black uppercase shadow-md"><Plus className="w-3 h-3" /> Tambah</button>}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {activeTab === "reports" && reports.map(r => (
                  <div key={r.id} onClick={()=>{setSelected(r); setMapTarget([r.lat, r.lng])}} className={`p-3 rounded-xl border-2 cursor-pointer ${selected?.id===r.id?'border-indigo-500 bg-indigo-50':'border-slate-50'} ${!r.isValidated && pulse ? 'border-red-400' : ''}`}>
                    <div className="flex justify-between mb-1"><span className="font-black text-[10px] uppercase">{r.type}</span><span className={`text-[7px] font-black px-2 py-0.5 rounded-full uppercase ${r.status==='Ditangani'?'bg-green-100 text-green-600':'bg-red-100 text-red-600'}`}>{r.status}</span></div>
                    <p className="text-[10px] font-bold text-slate-500">{r.village}, {r.district}</p>
                  </div>
                ))}
                {activeTab === "devices" && devices.map(d => (
                  <div
                    key={d.id}
                    onClick={() => { setSelected(d); setMapTarget([d.latitude, d.longitude]); }}
                    className={`p-4 rounded-2xl border-2 cursor-pointer transition-all shadow-sm bg-white hover:border-indigo-300 hover:bg-indigo-50/40 ${selected?.id===d.id?'border-indigo-600 bg-indigo-50':'border-slate-200'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="font-black text-xs uppercase text-slate-900 block truncate">{d.name || d.id}</span>
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 block truncate">{d.id}</span>
                      </div>
                      <span className={`shrink-0 text-[9px] font-black px-2 py-1 rounded-full uppercase border ${String(d.type).toLowerCase()==='flood' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-violet-50 text-violet-700 border-violet-200'}`}>
                        {d.type}
                      </span>
                    </div>
                    {(d.latitude !== undefined && d.longitude !== undefined) && (
                      <div className="mt-2 text-[10px] font-bold text-slate-600 font-mono">
                        {Number(d.latitude).toFixed(5)}, {Number(d.longitude).toFixed(5)}
                      </div>
                    )}
                  </div>
                ))}
                {activeTab === "features" && Array.isArray(features) && features.map(f => (
                  <div key={f.id} onClick={()=>{setSelected(f); const g = JSON.parse(f.geometry); setMapTarget(f.type==="Point" ? [g.coordinates[1], g.coordinates[0]] : [g.coordinates[0][1], g.coordinates[0][0]])}} className={`p-3 rounded-xl border-2 cursor-pointer ${selected?.id===f.id?'border-indigo-500 bg-indigo-50':'border-slate-50'}`}>
                    <span className="font-black text-[10px] uppercase block">{f.name}</span>
                    <span className="text-[8px] font-black px-1.5 py-0.5 bg-slate-100 rounded uppercase">{f.type}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="absolute inset-0 grid grid-rows-[auto_1fr_auto] bg-white z-40 overflow-hidden">
              <div className="p-4 border-b flex justify-between bg-slate-900 text-white shrink-0 shadow-md">
                <h3 className="text-[10px] font-black uppercase tracking-widest">{selected ? 'Edit' : 'Tambah'} {activeTab}</h3>
                <button onClick={() => setIsEditing(false)} className="p-1 hover:bg-white/10 rounded"><X className="w-4 h-4" /></button>
              </div>
              <div className="overflow-y-auto p-5 space-y-6">
                <div><label className="text-[9px] font-black text-slate-400 uppercase mb-1 block">Nama</label><input required value={formData.name || ""} onChange={e=>setFormData({...formData, name: e.target.value})} className="w-full px-4 py-3 rounded-xl border-2 text-xs font-bold text-slate-900" /></div>
                {activeTab === "reports" ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <select value={formData.district} onChange={(e)=>setFormData({...formData, district: e.target.value, village: REGION_DATA[e.target.value][0]})} className="p-3 bg-slate-50 rounded-xl text-xs font-bold text-slate-900">{Object.keys(REGION_DATA).map(d => <option key={d}>{d}</option>)}</select>
                      <select value={formData.village} onChange={(e)=>setFormData({...formData, village: e.target.value})} className="p-3 bg-slate-50 rounded-xl text-xs font-bold text-slate-900">{REGION_DATA[formData.district]?.map(v => <option key={v}>{v}</option>)}</select>
                    </div>
                    <textarea value={formData.desc || ""} onChange={e=>setFormData({...formData, desc: e.target.value})} placeholder="Deskripsi kejadian..." className="w-full p-4 bg-slate-50 rounded-xl text-xs font-bold text-slate-900 h-24" />
                  </div>
                ) : activeTab === "devices" ? (
                  <div className="space-y-4">
                     {/* EWS Toggle / Dropdown */}
                     <div>
                       <label className="text-[9px] font-black text-slate-400 uppercase mb-1 block">Kategori Perangkat</label>
                       <select value={isEwsSelected ? "ews" : "non_ews"} onChange={e => setFormData({ ...formData, is_ews: e.target.value === "ews" })} className="w-full p-3 bg-slate-50 rounded-xl text-xs font-bold text-slate-900 border-2">
                         <option value="ews">Early Warning System (EWS)</option>
                         <option value="non_ews">Perangkat Umum (Non-EWS)</option>
                       </select>
                     </div>

                     {/* Jenis EWS */}
                     <div>
                        <label className="text-[9px] font-black text-slate-400 uppercase mb-1 block">Jenis Perangkat / EWS</label>
                        <select
                          value={formData.type || "Longsor"}
                          onChange={e => {
                            const nextType = e.target.value;
                            const hasSensors = Array.isArray((formData as any).sensorsShown) && (formData as any).sensorsShown.length > 0;
                            let preset: string[] | undefined = undefined;
                            if (!hasSensors) {
                              if (nextType === "Banjir") preset = ["water", "gps"];
                              else if (nextType === "Longsor") preset = ["tilt", "vibration", "gps"];
                              else if (nextType === "Gempa Bumi") preset = ["vibration", "gps"];
                              else preset = ["gps"];
                            }
                            setFormData({ ...formData, type: nextType, sensorsShown: preset ?? (formData as any).sensorsShown });
                          }}
                          className="w-full p-3 bg-slate-50 rounded-xl text-xs font-bold text-slate-900 border-2"
                        >
                           {Object.keys(DISASTER_MAP).map(k => <option key={k} value={k}>{k}</option>)}
                           <option value="CCTV">CCTV</option>
                           <option value="Sirine">Sirine</option>
                           <option value="Gateway">Gateway</option>
                           <option value="Akses Point">Akses Point</option>
                           <option value="LoRa Gateway">LoRa Gateway</option>
                           <option value="LoRa Relay">LoRa Relay</option>
                           <option value="Server">Server</option>
                           <option value="Router">Router</option>
                           <option value="Camera">Camera</option>
                           <option value="Command Center">Command Center</option>
                           <option value="Lainnya">Lainnya</option>
                         </select>
                     </div>

                     {isEwsSelected && (
                     <div>
                        <label className="text-[9px] font-black text-slate-400 uppercase mb-1 block">Sensor Ditampilkan (Card Monitor)</label>
                        <div className="p-3 bg-slate-50 rounded-xl border-2 space-y-2">
                          <div className="flex flex-wrap gap-2">
                            {[
                              { id: "water", label: "Ketinggian Air" },
                              { id: "vibration", label: "Getaran" },
                              { id: "tilt", label: "Kemiringan" },
                              { id: "gps", label: "GPS" },
                            ].map((s) => {
                              const active = Array.isArray((formData as any).sensorsShown) && (formData as any).sensorsShown.includes(s.id);
                              return (
                                <button
                                  key={s.id}
                                  type="button"
                                  onClick={() => {
                                    const cur = Array.isArray((formData as any).sensorsShown) ? (formData as any).sensorsShown : [];
                                    const next = cur.includes(s.id) ? cur.filter((x: any) => x !== s.id) : [...cur, s.id];
                                    setFormData({ ...(formData as any), sensorsShown: next.length ? next : undefined });
                                  }}
                                  className={`px-3 py-2 rounded-lg text-[9px] font-black uppercase border transition-all ${active ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"}`}
                                >
                                  {s.label}
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex justify-between items-center">
                            <p className="text-[9px] font-bold text-slate-500">Jika kosong, aplikasi menampilkan sensor yang ada datanya.</p>
                            <button type="button" onClick={() => setFormData({ ...(formData as any), sensorsShown: undefined })} className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-[9px] font-black uppercase text-slate-600 hover:border-slate-300">
                              Auto
                            </button>
                          </div>
                        </div>
                     </div>
                     )}

                     {/* Seri EWS */}
                     <div>
                        <label className="text-[9px] font-black text-slate-400 uppercase mb-1 block">Nomor Seri / Kode</label>
                        <div className="flex gap-2">
                           <input value={formData.sensor_code || ""} onChange={e => setFormData({...formData, sensor_code: e.target.value})} className="w-full px-4 py-3 rounded-xl border-2 text-xs font-bold text-slate-900" placeholder="Contoh: EWS-LGS-001" />
                           <button onClick={generateSerial} className="px-3 py-2 bg-slate-100 rounded-xl text-[10px] font-black uppercase text-slate-600 hover:bg-slate-200">Generate</button>
                        </div>
                     </div>

                     {/* Firmware Download */}
                     {["Banjir", "Longsor", "Gempa Bumi", "CCTV"].includes(formData.type) && (
                        <div className="bg-indigo-50 p-3 rounded-xl border border-indigo-100">
                          <h4 className="text-[10px] font-black text-indigo-800 uppercase mb-2">Firmware ESP32/ESP8266</h4>
                          <p className="text-[9px] text-indigo-600 mb-3 leading-relaxed">
                             Download skrip .ino yang sudah dikonfigurasi dengan ID Perangkat di atas. 
                             Pastikan Library <b>WiFi</b> dan <b>HTTPClient</b> sudah terinstall di Arduino IDE.
                          </p>
                          <button onClick={downloadFirmware} className="w-full py-2 bg-indigo-600 text-white rounded-lg text-[10px] font-black uppercase hover:bg-indigo-700 flex items-center justify-center gap-2">
                             <i className="fa-solid fa-download"></i> Download Skrip .INO
                          </button>
                        </div>
                     )}

                     {/* Pilihan Icon */}
                     <div>
                        <label className="text-[9px] font-black text-slate-400 uppercase mb-1 block">Ikon Marker</label>
                        <div className="grid grid-cols-6 gap-2 bg-slate-50 p-2 rounded-xl border">
                          {ICON_PICKER.map(ico => (
                            <button key={ico.id} type="button" onClick={() => setFormData({...formData, icon: ico.id})} className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all ${formData.icon === ico.id ? 'bg-indigo-600 text-white shadow-lg scale-110' : 'bg-white text-slate-400 hover:bg-indigo-50'}`} title={ico.label}>
                              {ico.id.includes('/') || ico.id.includes('.svg') ? (
                                <img src={ico.id} className={`w-4 h-4 ${formData.icon === ico.id ? 'brightness-0 invert' : ''}`} />
                              ) : (
                                <i className={`fa-solid ${ico.id} text-xs`}></i>
                              )}
                            </button>
                          ))}
                        </div>
                     </div>

                     {/* Warna EWS */}
                     <div>
                        <label className="text-[9px] font-black text-slate-400 uppercase mb-1 block">Warna Marker</label>
                        <div className="flex gap-2 bg-slate-50 p-2 rounded-xl border overflow-x-auto">
                          {COLOR_PICKER.map(col => (
                            <button key={col.id} type="button" onClick={() => setFormData({...formData, color: col.id})} className={`w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all ${formData.color === col.id ? 'border-slate-900 scale-110 shadow-md' : 'border-transparent hover:scale-105'}`} style={{backgroundColor: col.id}}>
                              {formData.color === col.id && <CheckCircle2 className="w-4 h-4 text-white" />}
                            </button>
                          ))}
                        </div>
                     </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <select value={formData.type || "Point"} onChange={e=>{setFormData({...formData, type: e.target.value}); setDrawingPoints([])}} className="p-3 rounded-xl border-2 text-xs font-bold text-slate-900">
                        <option value="Point">Point</option><option value="LineString">Line</option><option value="Polygon">Polygon</option>
                      </select>
                      <select value={formData.category || "tempat"} onChange={e=>setFormData({...formData, category: e.target.value, year: e.target.value === "bencana" ? "2026" : null})} className="p-3 rounded-xl border-2 text-xs font-bold text-slate-900">
                        {LAYERS.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                      </select>
                    </div>
                    {formData.category === "bencana" && (
                      <div className="grid grid-cols-2 gap-3">
                        <select value={formData.year || "2026"} onChange={e=>setFormData({...formData, year: e.target.value})} className="p-3 rounded-xl border-2 text-xs font-bold text-slate-900">{DISASTER_YEARS.map(y => <option key={y} value={y}>{y}</option>)}</select>
                        <select value={formData.icon || "Longsor"} onChange={e=>{const type = e.target.value; setFormData({...formData, icon: type, color: DISASTER_MAP[type]?.color || "#ef4444"});}} className="p-3 rounded-xl border-2 text-xs font-bold text-slate-900">{Object.keys(DISASTER_MAP).map(t => <option key={t} value={t}>{t}</option>)}</select>
                      </div>
                    )}
                  </>
                )}
                <div className="p-4 bg-indigo-50 border-2 border-indigo-100 rounded-2xl space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-black text-indigo-900 uppercase">Geospasial</span>
                    <span className="text-[8px] font-bold text-indigo-400 uppercase">{drawingPoints.length > 0 ? `${drawingPoints[0][0].toFixed(4)}, ${drawingPoints[0][1].toFixed(4)}` : "Belum dipilih"}</span>
                  </div>
                  <div className="flex gap-2">
                    <button 
                      type="button" 
                      onClick={() => { 
                        setIsDrawing(!isDrawing); 
                        if (!isDrawing && drawingPoints.length === 0) {
                          alert("Klik di peta untuk menentukan lokasi device");
                        }
                      }} 
                      className={`flex-1 py-3 rounded-xl border-2 border-dashed font-black text-[10px] uppercase transition-all ${isDrawing ? 'bg-indigo-600 text-white animate-pulse' : 'bg-white text-indigo-600 hover:bg-indigo-50'}`}
                    >
                      {isDrawing ? "🎯 Mode Aktif - Klik Peta" : "📍 Tentukan Lokasi"}
                    </button>
                    {drawingPoints.length > 0 && (
                      <button 
                        type="button" 
                        onClick={() => { 
                          setDrawingPoints([]); 
                          setIsDrawing(false);
                        }} 
                        className="px-4 py-3 bg-red-500 text-white rounded-xl font-black text-[10px] uppercase hover:bg-red-600"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  {drawingPoints.length > 0 && (
                    <div className="p-2 bg-white rounded-lg border border-indigo-200">
                      <p className="text-[9px] text-indigo-700 font-bold">✅ Lokasi terpilih: {drawingPoints[0][0].toFixed(6)}, {drawingPoints[0][1].toFixed(6)}</p>
                    </div>
                  )}
                </div>
                {(activeTab === "features" && formData.type === "Point" && formData.category !== "bencana") && (
                  <div className="grid grid-cols-6 gap-2 bg-slate-50 p-2 rounded-xl border">
                    {ICON_PICKER.map(ico => <button key={ico.id} type="button" onClick={() => setFormData({...formData, icon: ico.id})} className={`w-9 h-9 rounded-lg flex items-center justify-center ${formData.icon === ico.id ? 'bg-indigo-600 text-white' : 'bg-white text-slate-400'}`}><i className={`fa-solid ${ico.id} text-xs`}></i></button>)}
                  </div>
                )}
              </div>
              <div className="p-4 border-t bg-slate-50 flex gap-3 shrink-0">
                <button 
                  type="button" 
                  disabled={loading || drawingPoints.length === 0} 
                  onClick={handleSave} 
                  className={`flex-1 py-3 rounded-xl font-black uppercase text-[10px] shadow-lg transition-all ${
                    loading || drawingPoints.length === 0 
                      ? 'bg-slate-300 text-slate-500 cursor-not-allowed' 
                      : 'bg-indigo-600 text-white hover:bg-indigo-700 active:scale-95'
                  }`}
                >
                  {loading ? '⏳ Menyimpan...' : '💾 SIMPAN PERUBAHAN'}
                </button>
                <button type="button" onClick={() => { setIsEditing(false); setDrawingPoints([]); }} className="px-6 py-3 bg-white border-2 text-slate-600 rounded-xl font-black uppercase text-[10px] hover:bg-slate-50">BATAL</button>
              </div>
            </div>
          )}
          
          {!isEditing && selected && (
            <div className="p-4 bg-slate-900 rounded-t-[32px] text-white space-y-4 absolute bottom-0 left-0 right-0 z-30 max-h-[70%] overflow-y-auto">
              {activeTab === "reports" ? (
                <>
                  <div className="relative group"><img src={selected.photo} className="w-full h-32 object-cover rounded-2xl border border-white/10" />{isAdmin && <button onClick={()=>deleteReport(selected.id)} className="absolute top-2 right-2 p-2 bg-red-600 rounded-lg"><Trash2 className="w-3 h-3" /></button>}</div>
                  <p className="text-[10px] font-bold text-indigo-300">{selected.address}</p>
                  <p className="text-[10px] italic opacity-80 mt-1">"{selected.desc}"</p>
                  <div className="bg-white/5 p-3 rounded-xl border border-white/10 space-y-3">
                    {['reporter', 'village', 'residents'].map(f => (
                      <label key={f} className={`flex items-center gap-3 p-2 bg-white/5 rounded-lg ${!canVerify ? 'opacity-50' : 'cursor-pointer'}`}>
                        <input type="checkbox" checked={selected.verif?.[f]} onChange={()=>updateVerif(selected.id, f)} disabled={!canVerify} className="w-3 h-3 rounded text-indigo-500" />
                        <p className="text-[9px] font-black uppercase">{f}</p>
                      </label>
                    ))}
                  </div>
                  {selected.status !== 'Ditangani' && canVerify && (
                    <button onClick={() => markAsValid(selected.id)} disabled={!(selected.verif?.reporter && selected.verif?.village && selected.verif?.residents)} className="w-full py-3 bg-green-600 rounded-xl font-black uppercase text-[10px] disabled:opacity-50">Validasi Laporan</button>
                  )}
                </>
              ) : (
                <div className="flex justify-between items-start">
                  <div><h3 className="font-black text-sm uppercase">{selected.name}</h3><p className="text-[9px] font-bold text-indigo-400 mt-2 uppercase">{selected.category || selected.type}</p></div>
                  {isAdmin && <div className="flex gap-2"><button onClick={() => startEdit(selected)} className="p-2 bg-white/10 rounded-lg hover:bg-indigo-600"><Edit className="w-3 h-3" /></button><button onClick={() => handleDelete(selected.id)} className="p-2 bg-red-600 rounded-lg"><Trash2 className="w-3 h-3" /></button></div>}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      <main className="flex-1 relative h-full">
        <MapContainer center={[-7.36, 109.68]} zoom={11} maxBounds={[[-7.7, 109.2], [-7.0, 110.1]]} className="h-full w-full" zoomControl={false}>
          <ZoomControl position="topright" /><ScaleControl position="bottomright" /><TileLayer url={tileUrl} attribution={tileAttribution} />
          <FlyTo target={mapTarget} />
          <DrawingHandler 
            active={isDrawing} 
            type={formData?.type || "Point"} 
            points={drawingPoints} 
            onAddPoint={(lat:any, lng:any) => { 
              if(activeTab==="reports" || formData?.type==="Point") { 
                setDrawingPoints([[lat, lng]]); 
                setIsDrawing(false); 
              } else {
                setDrawingPoints((p:any) => [...p, [lat, lng]]); 
              }
            }} 
            onFinish={() => setIsDrawing(false)} 
          />
          {activeTab === "devices" && showDeviceLinks && deviceLinkEdges.map((e) => {
            const a: LatLng = [e.a.lat, e.a.lng];
            const b: LatLng = [e.b.lat, e.b.lng];
            const positions = deviceLinkStyle === "curve" ? buildCurvedPositions(a, b) : [a, b];
            const pathOptions: any = deviceLinkStyle === "dashed"
              ? { color: "#ef4444", weight: 4, opacity: 0.9, dashArray: "10 10" }
              : { color: "#ef4444", weight: 4, opacity: 0.9 };
            return (
              <Polyline
                key={`${e.a.id}__${e.b.id}`}
                positions={positions}
                pathOptions={pathOptions}
              />
            );
          })}
          
          {/* Temporary drawing marker */}
          {isDrawing && drawingPoints.length > 0 && (
            <Marker
              position={drawingPoints[0]}
              icon={L.divIcon({
                html: `<div style="background:#6366f1;color:white;border-radius:50%;width:40px;height:40px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:10px;border:3px solid white;box-shadow:0 4px 8px rgba(0,0,0,0.3);animation:pulse 1.5s infinite;">
                  <i class="fa-solid fa-location-dot" style="font-size:16px;"></i>
                </div>`,
                className: 'drawing-marker',
                iconSize: [40, 40],
                iconAnchor: [20, 20]
              })}
            >
              <Popup>
                <div className="text-center">
                  <p className="font-black text-xs">Lokasi Dipilih</p>
                  <p className="text-[9px] text-gray-500">{drawingPoints[0][0].toFixed(4)}, {drawingPoints[0][1].toFixed(4)}</p>
                </div>
              </Popup>
            </Marker>
          )}
          
          {activeTab === "features" && Array.isArray(features) && features.map(f => {
            const g = JSON.parse(f.geometry);
            const isDis = f.category === "bencana"; const cfg = isDis ? (DISASTER_MAP[f.icon] || { color: f.color, icon: "fa-triangle-exclamation" }) : null;
            if (f.type === "Point") return <Marker key={f.id} position={[g.coordinates[1], g.coordinates[0]]} icon={createMarkerIcon(cfg?.color || f.color, cfg?.icon || f.icon)}><Popup><b>{f.name}</b></Popup></Marker>;
            if (f.type === "LineString") return <Polyline key={f.id} positions={g.coordinates.map((c:any)=>[c[1],c[0]])} color={cfg?.color || f.color} weight={4}><Popup><b>{f.name}</b></Popup></Polyline>;
            if (f.type === "Polygon") return <Polygon key={f.id} positions={g.coordinates.map((c:any)=>[c[1],c[0]])} color={cfg?.color || f.color} fillOpacity={0.4}><Popup><b>{f.name}</b></Popup></Polygon>;
            return null;
          })}
          {activeTab === "reports" && reports.map((r: any) => {
            const config = DISASTER_MAP[r.type] || { color: "#6366f1", icon: "fa-triangle-exclamation" };
            const statusColor = r.status === 'Ditangani' ? '#10b981' : (r.status === 'Proses Validasi' ? '#f59e0b' : '#ef4444');
            return <Marker key={r.id} position={[r.lat, r.lng]} icon={L.divIcon({ className: "report-marker", html: `<div style="background-color:${config.color};width:32px;height:32px;border-radius:50%;border:3px solid ${statusColor};display:flex;align-items:center;justify-content:center;color:white;box-shadow:0 4px 10px rgba(0,0,0,0.3);position:relative;"><i class="fa-solid ${config.icon} text-xs"></i>${r.status === 'Ditangani' ? '<div style="position:absolute;top:-4px;right:-4px;background:#10b981;width:14px;height:14px;border-radius:50%;border:2px solid white;display:flex;align-items:center;justify-content:center;font-size:8px;"><i class="fa-solid fa-check"></i></div>' : ''}</div>`, iconSize: [32, 32], iconAnchor: [16, 16] })} eventHandlers={{ click: () => setSelected(r) }} />;
          })}
          {activeTab === "devices" && devices.map((d: any) => {
            const defaultColor = String(d.type).toLowerCase() === 'flood' ? '#3b82f6' : '#8b5cf6';
            const icon = d.icon || 'fa-water'; 
            const color = d.color || defaultColor;
            return <Marker key={d.id} position={[d.latitude, d.longitude]} icon={createMarkerIcon(color, icon)} eventHandlers={{ click: () => setSelected(d) }} />;
          })}
        </MapContainer>
      </main>
    </div>
  );
}
