"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, TileLayer, GeoJSON, LayersControl, LayerGroup, useMap, ScaleControl, Marker, Popup, Polyline, Polygon, ImageOverlay } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import L from "leaflet";
import InaRiskChart from "./InaRiskChart";
import IrbiDashboard from "./IrbiDashboard";
import DemElevationLayer, { DEM_COLOR_STOPS } from "./DemElevationLayer";
import { BASEMAP_CATALOG, getBasemapCandidates } from "@/lib/basemap";

async function fetchJsonSafe<T>(url: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(url);
    if (!res.ok) return fallback;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

const LAYERS_CONFIG = [
  // === KERAWANAN BENCANA (KRB RTRW SIMTARU) ===
  { id: "krb_banjir", name: "Zona Rawan Banjir", file: "kerawanan_banjir.geojson", color: "#facc15", cat: "Kerawanan Bencana", icon: "fa-house-flood-water" },
  { id: "krb_longsor", name: "Zona Rawan Longsor", file: "kerawanan_longsor.geojson", color: "#fb923c", cat: "Kerawanan Bencana", icon: "fa-person-falling-burst" },
  { id: "krb_gunungapi", name: "Zona Gunung Berapi", file: "kerawanan_gunungapi.geojson", color: "#dc2626", cat: "Kerawanan Bencana", icon: "fa-volcano" },
  { id: "desa", name: "Batas Desa", file: "peta_desa.geojson", color: "#94a3b8", cat: "Administrasi", icon: "fa-map" },
  { id: "sungai_garis_kab", name: "Sungai (Garis Detil)", file: "KAB. BANJARNEGARA/sungai", color: "#3b82f6", cat: "Hidrologi", icon: "fa-water" },
  { id: "sungai_area_kab", name: "Sungai (Area)", file: "KAB. BANJARNEGARA/sungai_area.geojson", color: "#0ea5e9", cat: "Hidrologi", icon: "fa-water" },
  { id: "sungai_lokal", name: "Sungai (data lokal)", file: "sungai.geojson", color: "#3b82f6", cat: "Hidrologi", icon: "fa-droplet" },
  { id: "air_permukaan", name: "Waduk / danau / kolam", file: "banjarnegara-air-permukaan.geojson", color: "#0ea5e9", cat: "Hidrologi", icon: "fa-water" },
  { id: "danau_new", name: "Danau / Waduk (Detail)", file: "new/danau.geojson", color: "#0c4a6e", cat: "Hidrologi", icon: "fa-water" },
  { id: "irigasi", name: "Saluran irigasi / kanal", file: "sungai.geojson", color: "#60a5fa", cat: "Hidrologi", icon: "fa-faucet-drip" },
  // Impor ESMap: indikasi genangan, pola ruang, HAND, dan frekuensi genangan Sentinel-1
  { id: "krb_esmap", name: "Indikasi Genangan (ESMap)", file: "krb_esmap.geojson", color: "#0891b2", cat: "Kerawanan Bencana", icon: "fa-house-flood-water" },
  // Pola Ruang RTRW dipecah 13 kawasan — masing-masing satu checkbox
  { id: "pr_tanaman_pangan", name: "Tanaman Pangan (RTRW)", file: "pola_ruang/tanaman_pangan.geojson", color: "#65a30d", cat: "Tata Guna Lahan", icon: "fa-wheat-awn" },
  { id: "pr_hortikultura", name: "Kawasan Hortikultura", file: "pola_ruang/hortikultura.geojson", color: "#a3e635", cat: "Tata Guna Lahan", icon: "fa-carrot" },
  { id: "pr_perkebunan", name: "Perkebunan (RTRW)", file: "pola_ruang/perkebunan.geojson", color: "#166534", cat: "Tata Guna Lahan", icon: "fa-tree" },
  { id: "pr_permukiman_perdesaan", name: "Permukiman Perdesaan (RTRW)", file: "pola_ruang/permukiman_perdesaan.geojson", color: "#fbbf24", cat: "Tata Guna Lahan", icon: "fa-house" },
  { id: "pr_permukiman_perkotaan", name: "Permukiman Perkotaan (RTRW)", file: "pola_ruang/permukiman_perkotaan.geojson", color: "#f59e0b", cat: "Tata Guna Lahan", icon: "fa-city" },
  { id: "pr_badan_air", name: "Badan Air (RTRW)", file: "pola_ruang/badan_air.geojson", color: "#38bdf8", cat: "Tata Guna Lahan", icon: "fa-water" },
  { id: "pr_hutan_lindung", name: "Hutan Lindung (RTRW)", file: "pola_ruang/hutan_lindung.geojson", color: "#052e16", cat: "Tata Guna Lahan", icon: "fa-shield-heart" },
  { id: "pr_hutan_produksi_terbatas", name: "Hutan Produksi Terbatas", file: "pola_ruang/hutan_produksi_terbatas.geojson", color: "#14532d", cat: "Tata Guna Lahan", icon: "fa-tree" },
  { id: "pr_hutan_produksi_tetap", name: "Hutan Produksi Tetap", file: "pola_ruang/hutan_produksi_tetap.geojson", color: "#22c55e", cat: "Tata Guna Lahan", icon: "fa-tree" },
  { id: "pr_industri", name: "Kawasan Industri (RTRW)", file: "pola_ruang/industri.geojson", color: "#1f2937", cat: "Tata Guna Lahan", icon: "fa-industry" },
  { id: "pr_cagar_alam", name: "Cagar Alam (RTRW)", file: "pola_ruang/cagar_alam.geojson", color: "#0d9488", cat: "Tata Guna Lahan", icon: "fa-paw" },
  { id: "pr_cagar_budaya", name: "Kawasan Cagar Budaya", file: "pola_ruang/cagar_budaya.geojson", color: "#7c3aed", cat: "Tata Guna Lahan", icon: "fa-landmark" },
  { id: "pr_keunikan_batuan_fosil", name: "Keunikan Batuan & Fosil", file: "pola_ruang/keunikan_batuan_fosil.geojson", color: "#78716c", cat: "Tata Guna Lahan", icon: "fa-gem" },
  { id: "hand_esmap", name: "HAND — Kedalaman Relatif Drainase", type: "raster_tiles", url: "/sungai/data/hand_merit/{z}/{x}/{y}.png", minZoom: 8, maxZoom: 14, color: "#06b6d4", cat: "Bencana", icon: "fa-water", opacity: 0.75 },
  { id: "s1_freq_esmap", name: "Frekuensi Genangan Sentinel-1", type: "raster_tiles", url: "/sungai/data/s1_freq/{z}/{x}/{y}.png", minZoom: 8, maxZoom: 14, color: "#0284c7", cat: "Bencana", icon: "fa-satellite-dish", opacity: 0.7 },
  // Data resmi SIMTARU: ruas jalan + batas kecamatan (geojson/index legacy)
  { id: "jalan_ruas_simtaru", name: "Jalan Ruas (SIMTARU)", file: "simtaru/jalan_ruas.geojson", color: "#ca8a04", cat: "Transportasi", icon: "fa-route" },
  { id: "batas_kec_simtaru", name: "Batas Kecamatan (Resmi)", file: "simtaru/batas_kecamatan.geojson", color: "#64748b", cat: "Administrasi", icon: "fa-border-all" },
  { id: "jalan_all", name: "Jalan & infrastruktur", file: "jalan.geojson", color: "#f59e0b", cat: "Transportasi", icon: "fa-road" },
  { id: "jalan_kab", name: "Jalan Kabupaten", file: "jalan_kabupaten.geojson", color: "#d97706", cat: "Transportasi", icon: "fa-car-side" },
  { id: "jalan_prov", name: "Jalan Provinsi", file: "jalan_provinsi.geojson", color: "#b45309", cat: "Transportasi", icon: "fa-truck" },
  { id: "pemukiman", name: "Area Pemukiman", file: "KAB. BANJARNEGARA/pemukiman.geojson", color: "#f97316", cat: "Infrastruktur", icon: "fa-city" },
  { id: "bangunan", name: "Bangunan (GeoJSON lokal)", file: "buildings-banjarnegara-clipped.geojson", color: "#64748b", cat: "Infrastruktur", icon: "fa-building" },
  { id: "bangunan_area_new", name: "Area Bangunan (Detail)", file: "new/bangunan_area.geojson", color: "#78350f", cat: "Infrastruktur", icon: "fa-building" },
  { id: "bangunan_titik_new", name: "Titik Bangunan (Detail)", file: "new/bangunan_titik", color: "#451a03", cat: "Infrastruktur", icon: "fa-circle-dot" },
  { id: "ibadah_new", name: "Tempat Ibadah", file: "new/ibadah.geojson", color: "#7e22ce", cat: "Infrastruktur", icon: "fa-place-of-worship" },
  { id: "rambu", name: "Rambu Lalu Lintas", file: "rambu_only.geojson", color: "#eab308", cat: "Infrastruktur", icon: "fa-traffic-light" },
  { id: "pju", name: "Lampu PJU / Penerangan", file: "pju.geojson", color: "#f59e0b", cat: "Infrastruktur", icon: "fa-lightbulb" },
  // Titik penting OSM: lampu lalu lintas, perlintasan kereta, SPBU, rumah sakit, dll (75 titik)
  { id: "titik_penting", name: "Titik Penting (POI)", file: "titik-penting.geojson", color: "#dc2626", cat: "Infrastruktur", icon: "fa-location-dot" },
  { id: "kontur", name: "Kontur tanah / elevasi", file: "kontur-banjarnegara.geojson", color: "#8b5cf6", cat: "Topografi", icon: "fa-mountain" },
  // { id: "kontur_full", name: "Kontur Lengkap (Detail)", file: "KAB. BANJARNEGARA/kontur_full", color: "#8b5cf6", cat: "Topografi", icon: "fa-mountain-sun" },
  { id: "tanah", name: "Jenis Tanah (Banjarnegara)", file: "tanah-banjarnegara.geojson", color: "#d97706", cat: "Topografi", icon: "fa-hill-rockslide" },
  { id: "sawah_new", name: "Sawah", file: "new/sawah.geojson", color: "#4ade80", cat: "Tata Guna Lahan", icon: "fa-seedling" },
  { id: "ladang_new", name: "Ladang / Tegalan", file: "new/ladang.geojson", color: "#84cc16", cat: "Tata Guna Lahan", icon: "fa-wheat" },
  { id: "kebun_new", name: "Perkebunan", file: "new/kebun.geojson", color: "#166534", cat: "Tata Guna Lahan", icon: "fa-tree" },
  { id: "tambang_new", name: "Area Pertambangan", file: "new/tambang.geojson", color: "#1f2937", cat: "Tata Guna Lahan", icon: "fa-industry" },
  { id: "big_tanah", name: "Zona kerentanan tanah (BIG)", file: "cache_landslide.json", color: "#f43f5e", cat: "Bencana", icon: "fa-warning" },
  { id: "natural", name: "Area alami (hutan/taman)", file: "natural.geojson", color: "#15803d", cat: "Lingkungan", icon: "fa-tree" },
  { id: "bahaya_banjir", name: "Peta Bahaya Banjir (BNPB)", type: "arcgis_image", url: "https://gis.bnpb.go.id/server/rest/services/inarisk/layer_bahaya_banjir/ImageServer/exportImage?F=image&FORMAT=PNG32&TRANSPARENT=true&SIZE=1158%2C973&BBOX=12144450.718491517%2C-912335.8167964853%2C12363452.805747215%2C-728321.1096291321&BBOXSR=3857&IMAGESR=3857&DPI=90", bounds: [[-8.196, 109.100], [-6.544, 111.065]], color: "#0ea5e9", cat: "Bencana", icon: "fa-water" },
  { id: "bahaya_cuaca", name: "Peta Bahaya Cuaca Ekstrim (BNPB)", type: "arcgis_image", url: "https://gis.bnpb.go.id/server/rest/services/inarisk/layer_bahaya_cuaca_ekstrim/ImageServer/exportImage?F=image&FORMAT=PNG32&TRANSPARENT=true&SIZE=1159%2C972&BBOX=12168057.250716235%2C-854737.967695456%2C12241073.65211188%2C-793502.4697173997&BBOXSR=3857&IMAGESR=3857&DPI=90", bounds: [[-7.674, 109.307], [-7.126, 109.963]], color: "#f59e0b", cat: "Bencana", icon: "fa-cloud-bolt" },
  { id: "bahaya_longsor", name: "Peta Bahaya Tanah Longsor (BNPB)", type: "arcgis_image", url: "https://gis.bnpb.go.id/server/rest/services/inarisk/layer_bahaya_tanah_longsor/ImageServer/exportImage?F=image&FORMAT=PNG32&TRANSPARENT=true&SIZE=1158%2C973&BBOX=12174009.783704797%2C-851188.7588369228%2C12238542.493225245%2C-796965.6790757853&BBOXSR=3857&IMAGESR=3857&DPI=90", bounds: [[-7.646, 109.361], [-7.157, 109.940]], color: "#a855f7", cat: "Bencana", icon: "fa-hill-rockslide" },
  { id: "tempat", name: "Nama desa/kota (tempat)", file: "tempat.geojson", color: "#4f46e5", cat: "Informasi", icon: "fa-location-dot" },
  { id: "laporan", name: "Laporan Masyarakat (Live)", color: "#ec4899", cat: "Informasi", icon: "fa-comment-dots" }
];

const DISASTER_MAP: Record<string, { color: string, icon: string }> = {
  "Tanah Longsor": { color: "#a855f7", icon: "fa-hill-rockslide" },
  "Banjir": { color: "#3b82f6", icon: "fa-house-flood-water" },
  "Kebakaran": { color: "#ef4444", icon: "fa-fire" },
  "Karhutla": { color: "#dc2626", icon: "fa-fire-flame-curved" },
  "Kekeringan": { color: "#eab308", icon: "fa-sun" },
  "Cuaca Ekstrem": { color: "#f59e0b", icon: "fa-cloud-bolt" },
  "Angin Kencang": { color: "#06b6d4", icon: "fa-wind" },
  "Gempa Bumi": { color: "#f59e0b", icon: "fa-house-crack" },
  "Rumah Roboh": { color: "#64748b", icon: "fa-house" },
  "Kecelakaan": { color: "#f97316", icon: "fa-car-burst" },
  "Laka Air": { color: "#0284c7", icon: "fa-person-swimming" },
  "Pelayanan Air Bersih": { color: "#0891b2", icon: "fa-droplet" },
  "Orang Hilang": { color: "#6366f1", icon: "fa-person-circle-question" },
  "Pohon Tumbang": { color: "#16a34a", icon: "fa-tree" },
  "Letusan Gunung Api": { color: "#dc2626", icon: "fa-volcano" },
  "Petir": { color: "#facc15", icon: "fa-bolt" },
  "Tidak Terklasifikasi": { color: "#94a3b8", icon: "fa-circle-question" }
};

const DISASTER_YEARS = ["2026", "2025", "2024", "2023", "2022", "2021"];
const DISASTER_TYPES_2026 = [
  { id: "longsor", label: "Tanah Longsor", color: "#a855f7", icon: "fa-solid fa-hill-rockslide" },
  { id: "karhutla", label: "Karhutla", color: "#dc2626", icon: "fa-solid fa-fire-flame-curved" },
  { id: "kekeringan", label: "Kekeringan", color: "#eab308", icon: "fa-solid fa-sun" },
  { id: "cuaca_ekstrem", label: "Cuaca Ekstrem", color: "#f59e0b", icon: "fa-solid fa-cloud-bolt" }
];

const DISASTER_TYPES = [
  { id: "longsor", label: "Tanah Longsor", keywords: ["Tanah Longsor", "Longsor", "Landslide"], color: "#a855f7", icon: "fa-solid fa-hill-rockslide" },
  { id: "banjir", label: "Banjir", keywords: ["Banjir", "Flood"], color: "#3b82f6", icon: "fa-solid fa-house-flood-water" },
  { id: "kebakaran", label: "Karhutla", keywords: ["Karhutla", "Kebakaran", "Kebakaran Hutan", "Fire"], color: "#dc2626", icon: "fa-solid fa-fire-flame-curved" },
  { id: "kekeringan", label: "Kekeringan", keywords: ["Kekeringan"], color: "#eab308", icon: "fa-solid fa-sun" },
  { id: "cuaca_ekstrem", label: "Cuaca Ekstrem", keywords: ["Cuaca Ekstrem"], color: "#f59e0b", icon: "fa-solid fa-cloud-bolt" },

  { id: "angin", label: "Angin Kencang", keywords: ["Angin Kencang"], color: "#06b6d4", icon: "fa-solid fa-wind" },
  { id: "gempa", label: "Gempa Bumi", keywords: ["Gempa Bumi"], color: "#f59e0b", icon: "fa-solid fa-house-crack" },
  { id: "rumah_roboh", label: "Rumah Roboh", keywords: ["Rumah Roboh"], color: "#64748b", icon: "fa-solid fa-house" },
  { id: "kecelakaan", label: "Kecelakaan", keywords: ["Kecelakaan"], color: "#f97316", icon: "fa-solid fa-car-burst" },
  { id: "laka_air", label: "Laka Air", keywords: ["Laka Air"], color: "#0284c7", icon: "fa-solid fa-person-swimming" },
  { id: "pelayanan_air", label: "Pelayanan Air Bersih", keywords: ["Pelayanan Air Bersih"], color: "#0891b2", icon: "fa-solid fa-droplet" },
  { id: "orang_hilang", label: "Orang Hilang", keywords: ["Orang Hilang"], color: "#6366f1", icon: "fa-solid fa-person-circle-question" },
  { id: "pohon_tumbang", label: "Pohon Tumbang", keywords: ["Pohon Tumbang"], color: "#16a34a", icon: "fa-solid fa-tree" },
  { id: "gunungapi", label: "Letusan Gunung Api", keywords: ["Letusan Gunung Api"], color: "#dc2626", icon: "fa-solid fa-volcano" },
  { id: "petir", label: "Petir", keywords: ["Petir"], color: "#facc15", icon: "fa-solid fa-bolt" },
  { id: "lainnya", label: "Tidak Terklasifikasi", keywords: ["Tidak Terklasifikasi"], color: "#94a3b8", icon: "fa-solid fa-circle-question" }
];

function canonicalDisasterType(properties: any): string {
  const raw = [properties?.event_type, properties?.event_type_raw, properties?.jenis_bencana, properties?.["JENIS_KEJADIAN"], properties?.["JENIS KEJADIAN"], properties?.type, properties?.category, properties?.hazard]
    .filter(Boolean).join(" ").toLocaleLowerCase("id-ID");
  const match = DISASTER_TYPES.find(type => type.keywords.some(keyword => raw.includes(keyword.toLocaleLowerCase("id-ID"))));
  return match?.label || "Tidak Terklasifikasi";
}

function normalizeHistoricalDisaster(data: any, year: string): any {
  if (!data || data.type !== "FeatureCollection" || !Array.isArray(data.features)) return data;
  return {
    ...data,
    features: data.features.filter((feature: any) => feature?.geometry).map((feature: any) => ({
      ...feature,
      properties: {
        ...feature.properties,
        event_type: canonicalDisasterType(feature.properties),
        event_date: feature.properties?.event_date || feature.properties?.tanggal || feature.properties?.date || `${year}-01-01`,
        location: feature.properties?.location || feature.properties?.lokasi || feature.properties?.keterangan || "Lokasi tidak tersedia",
      },
    })),
  };
}

const firstDisasterValue = (...values: any[]) => values.find(value => value !== null && value !== undefined && String(value).trim() !== "" && String(value).toLowerCase() !== "null");

function disasterMatchKey(properties: any, year: string): string {
  const id = firstDisasterValue(properties?.event_id, properties?.No, properties?.no, properties?.id);
  if (id) return `${year}|id|${String(id).trim().toLowerCase()}`;
  const location = firstDisasterValue(properties?.location, properties?.lokasi, properties?.["LOKASI_KEJADIAN_Desa__Kecamatan"], properties?.["LOKASI KEJADIAN Desa Kecamatan"]);
  const type = canonicalDisasterType(properties);
  const coordinates = firstDisasterValue(properties?.coordinates, properties?.KOORDINAT);
  return `${year}|${String(coordinates || "").trim().toLowerCase()}|${type}|${String(location || "").trim().toLowerCase()}`;
}

function findRichHistoricalProperties(feature: any, archive: any, year: string): any {
  const archiveFeatures = Array.isArray(archive?.features) ? archive.features : [];
  const target = disasterMatchKey(feature?.properties, year);
  const match = archiveFeatures.find((candidate: any) => disasterMatchKey(candidate?.properties, year) === target);
  if (match) return match.properties || {};
  const normalizedLocation = String(firstDisasterValue(feature?.properties?.location, "")).toLowerCase().trim();
  const normalizedType = canonicalDisasterType(feature?.properties);
  return archiveFeatures.find((candidate: any) => {
    const p = candidate?.properties || {};
    return canonicalDisasterType(p) === normalizedType && String(firstDisasterValue(p.location, p.lokasi, p["LOKASI_KEJADIAN_Desa__Kecamatan"], "")).toLowerCase().includes(normalizedLocation);
  })?.properties || {};
}

function proxiedDisasterMedia(properties: any): string[] {
  const raw = firstDisasterValue(properties?.gx_media_links, properties?.photo, properties?.foto, properties?.image, properties?.image_url);
  if (!raw) return [];
  return String(raw).split(/\s+/).filter(Boolean).filter((url: string) => /^https?:\/\//i.test(url)).map((url: string) =>
    /^https:\/\/mymaps\.usercontent\.google\.com\//i.test(url)
      ? `/sungai/api/proxy/image?url=${encodeURIComponent(url)}`
      : url
  );
}

const GOOGLE_MAPS_URL_RE = /https?:\/\/(?:maps\.app\.goo\.gl|maps\.google\.[^\s/]+)(?:\/[^\s]*)?/gi;

function renderDisasterValue(value: any) {
  const text = String(value);
  const matches = Array.from(text.matchAll(GOOGLE_MAPS_URL_RE));
  if (matches.length === 0) return text;

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  matches.forEach((match, index) => {
    const url = match[0];
    const start = match.index || 0;
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(
      <span key={`${url}-${index}`} className="inline-flex flex-wrap items-center gap-1 align-middle">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-indigo-700 underline decoration-indigo-300 underline-offset-2 break-all hover:text-indigo-900"
          title="Buka lokasi di Google Maps"
        >
          {url}
        </a>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[9px] font-bold uppercase text-indigo-700 hover:bg-indigo-100"
          title="Buka lokasi di Google Maps"
        >
          <i className="fa-solid fa-map-location-dot" aria-hidden="true"></i>
          Peta
        </a>
      </span>
    );
    cursor = start + url.length;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

function disasterDetailSections(properties: any, year: string) {
  const value = (...keys: string[]) => firstDisasterValue(...keys.map(key => properties?.[key]));
  return [
    { title: "Identitas Kejadian", fields: [["ID kejadian", value("event_id", "No", "no", "id")], ["Jenis bencana", value("JENIS_KEJADIAN", "JENIS KEJADIAN", "event_type_raw", "event_type")], ["Tanggal kejadian", value("WAKTU_KEJADIAN", "WAKTU KEJADIAN", "event_datetime", "event_date", "tanggal", "date", "year") || year], ["Jam kejadian", value("JAM_KEJADIAN_WIB", "JAM KEJADIAN WIB", "Pukul", "jam", "time")]] },
    { title: "Lokasi", fields: [["Desa / Kecamatan", value("LOKASI_KEJADIAN_Desa__Kecamatan", "LOKASI KEJADIAN Desa Kecamatan", "location", "lokasi")], ["Dusun / RT-RW", value("LOKASI_KEJADIAN_Dusun__RTRW", "LOKASI KEJADIAN Dusun RTRW", "dusun", "rt_rw")], ["Koordinat", value("KOORDINAT", "coordinates", "coordinate", "latlng")]] },
    { title: "Kronologi dan Dampak", fields: [["Kronologi / kondisi umum", value("KRONOLOGI_KONDISI_UMUM", "KONDISI UMUM", "description", "chronology", "kronologi")], ["Bangunan / dampak fisik", value("DAMPAK_Bangunan_Fisik", "DAMPAK Bangunan/ Fisik", "Fisik", "impact", "dampak")], ["Korban jiwa / luka", value("DAMPAK_Jiwa_Luka", "Luka", "casualties", "korban")], ["Pengungsian", value("DAMPAK_Pengungsian", "Pengungsian", "evacuation")], ["Infrastruktur", value("Infrastruktur")]] },
    { title: "Penanganan", fields: [["Tindakan penanganan", value("PENANGANAN", "penanganan", "handling", "response")], ["Tim terlibat", value("TIM_TERLIBAT", "tim_terlibat")], ["Petugas BPBD", value("PETUGAS_BPBD", "petugas_bpbd")], ["Saran / tindak lanjut", value("SARAN_TL", "saran_tl", "recommendation")]] },
    { title: "Sumber dan Catatan", fields: [["Narasumber", value("NARA_SUMBER", "narasumber", "source", "sumber")], ["Keterangan lain", value("KETERANGAN_LAIN", "keterangan_lain", "keterangan", "notes")]] },
  ].map(section => ({ ...section, fields: section.fields.filter(([, field]) => field !== undefined && field !== "") }));
}

function Controller({ setPos }: any) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const onMove = (e: any) => setPos(`${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`);
    map.on("mousemove", onMove);
    return () => { map.off("mousemove", onMove); };
  }, [map, setPos]);
  return null;
}

function MapViewportOffset() {
  const map = useMap();
  useEffect(() => {
    // The right disaster-history panel overlays the map, so move the visual center left.
    const applyOffset = () => {
      map.setView([-7.36, 109.72], 11.45, { animate: false });
      map.panBy([-180, 0], { animate: false });
    };
    const timer = window.setTimeout(applyOffset, 100);
    return () => window.clearTimeout(timer);
  }, [map]);
  return null;
}

function BaseTileLayer({ url, attribution }: { url: string; attribution?: string }) {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    if (!map.getPane("tilePane")) return;
    const layer = L.tileLayer(url, { attribution });
    layer.addTo(map);
    return () => {
      layer.remove();
    };
  }, [map, url, attribution]);
  return null;
}

function BaseLayerSync({ onChange }: { onChange: (name: string) => void }) {
  const map = useMap();
  useEffect(() => {
    const handleChange = (event: L.LayersControlEvent) => onChange(event.name);
    map.on("baselayerchange", handleChange);
    return () => {
      map.off("baselayerchange", handleChange);
    };
  }, [map, onChange]);
  return null;
}

export default function DashboardExplorer({ mapTheme = "light" }: { mapTheme?: "light" | "dark" }) {
  const [selected, setSelected] = useState(["desa"]);
  const [basemapId, setBasemapId] = useState("esri-imagery");
  const automaticBasemap = getBasemapCandidates(mapTheme)[0];
  const [selectedDisasters, setSelectedDisasters] = useState<Record<string, any>>({});
  const [expandedYear, setExpandedYear] = useState<string | null>(null);
  const [dataCache, setDataCache] = useState<Record<string, any>>({});
  const loadingDisasters = useRef(new Set<string>());
  const [mousePos, setMousePos] = useState("-");
  const [boundary, setBoundary] = useState<any>(null); // Removed - use peta_desa (blue) instead
  const [dynamicMarkers, setDynamicMarkers] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [selectedFeature, setSelectedFeature] = useState<any>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [isIrbiOpen, setIsIrbiOpen] = useState(false);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
    "Kerawanan Bencana": true,
    Administrasi: true,
    Bencana: true
  });
  // Basemap bebas-API dengan fallback otomatis (lihat src/lib/basemap.ts).
  // tileUrl/tileAttribution lama (OSM/CARTO) diganti karena CARTO kini minta API key.
  const gibsDate = useMemo(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }, []);
  const gibsAttribution = '&copy; <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noreferrer">NASA GIBS</a>';
  const gibsModisTrueColorUrl = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${gibsDate}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpeg`;
  const gibsImergRainRateUrl = `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/${gibsDate}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`;

  // Removed batas-admin.geojson fetch - using peta_desa (blue) only

  useEffect(() => {
    fetchJsonSafe<any[]>("/sungai/api/locations", []).then(data => setDynamicMarkers(Array.isArray(data) ? data : []));
    fetchJsonSafe<any[]>("/sungai/api/reports", []).then(data => setReports(Array.isArray(data) ? data : []));
  }, []);

  useEffect(() => {
    // Only fetch data for currently selected layers that are not yet cached
    selected.forEach((id: any) => {
      if (!dataCache[id]) {
        const cfg = LAYERS_CONFIG.find((l: any) => l.id === id);
        if (cfg) {
          // Fetch logic based on configuration type
          let fetchUrl = "";
          if (cfg.file) fetchUrl = "/sungai/data/" + cfg.file;
          else if (cfg.url && !cfg.type) fetchUrl = cfg.url; // For API endpoints like BIG landslide

          if (fetchUrl) {
             fetch(fetchUrl)
               .then(r => {
                 if (!r.ok) {
                    console.error(`Fetch failed for layer ${id} at ${fetchUrl}: ${r.status} ${r.statusText}`);
                    throw new Error(`Network response was not ok: ${r.status}`);
                 }
                 return r.json();
               })
               .then(d => {
                 if(d && d.type) setDataCache(p => ({...p, [id]:d}));
               })
               .catch(e => console.error(`Failed to load layer ${id}:`, e));
          }
        }
      }
    });

    // Historical logs are published in normalized files. Do not request removed legacy files.
    DISASTER_YEARS.forEach(y => {
      const normalizedFile = `bencana-banjarnegara-${y}.normalized.geojson`;
      const isYearActive = Object.keys(selectedDisasters).some(k => k.startsWith(y) && selectedDisasters[k]);

      if (isYearActive && !dataCache[normalizedFile] && !loadingDisasters.current.has(normalizedFile)) {
        loadingDisasters.current.add(normalizedFile);
        const archiveKey = `bencana-banjarnegara-${y}.archive.geojson`;
        const loadArchive = fetch(`/sungai/api/disaster-archive/${y}`)
          .then(r => r.ok ? r.json() : null)
          .catch(() => null);
        fetch("/sungai/data/" + normalizedFile)
          .then(r => {
            if (!r.ok) throw new Error(`HTTP ${r.status} for ${normalizedFile}`);
            return r.json();
          })
          .then(async d => {
            const archive = await loadArchive;
            setDataCache(p => ({ ...p, [normalizedFile]: normalizeHistoricalDisaster(d, y), ...(archive ? { [archiveKey]: archive } : {}) }));
          })
          .catch(e => console.error(`Failed to load historical disasters for ${y}:`, e))
          .finally(() => loadingDisasters.current.delete(normalizedFile));
      }
    });
  }, [selected, selectedDisasters, dataCache]);

  const getSoilStyle = (f: any) => {
    const type = (f.properties?.MACAM_TANA || "").toLowerCase();
    let color = "#d97706"; // Default

    if (type.includes("aluvial")) color = "#78716c"; // Abu-abu kecoklatan (Endapan)
    else if (type.includes("andosol")) color = "#262626"; // Hitam (Vulkanik subur)
    else if (type.includes("latosol")) color = "#b91c1c"; // Merah bata (Tanah tua)
    else if (type.includes("regosol")) color = "#facc15"; // Kuning (Pasir vulkanik)
    else if (type.includes("grumosol")) color = "#4b5563"; // Abu-abu gelap (Lempung berat)
    else if (type.includes("mediteran")) color = "#ef4444"; // Merah terang (Kapur)
    else if (type.includes("litosol")) color = "#854d0e"; // Coklat berbatu (Tanah dangkal)
    else if (type.includes("podsolik")) color = "#d97706"; // Kuning kemerahan

    return {
      color: color,
      weight: 1,
      opacity: 0.8,
      fillOpacity: 0.5,
      fillColor: color
    };
  };

  const getContourStyle = (f: any) => {
    // Properti ketinggian bisa berupa HEIGHT, ELEVATION, atau contour
    const h = f.properties?.HEIGHT || f.properties?.ELEVATION || f.properties?.contour || f.properties?.VALKNT || 0;

    // Skema warna berdasarkan ketinggian (Hypsometric tint MENYOLOK)
    let color = "#22c55e"; // Dataran rendah (Hijau Terang)

    if (h > 2000) color = "#7f1d1d"; // Puncak Gunung (Merah Tua Gelap)
    else if (h > 1500) color = "#dc2626"; // Pegunungan (Merah)
    else if (h > 1000) color = "#ea580c"; // Dataran Tinggi Atas (Oranye Tua)
    else if (h > 750) color = "#f97316"; // Dataran Tinggi (Oranye)
    else if (h > 500) color = "#fbbf24"; // Perbukitan Tinggi (Kuning Emas)
    else if (h > 250) color = "#facc15"; // Perbukitan (Kuning)
    else if (h > 100) color = "#4ade80"; // Dataran Rendah (Hijau Muda)
    else color = "#22c55e"; // Sangat Rendah (Hijau)

    return {
      color: color,
      weight: h % 500 === 0 ? 2 : (h % 100 === 0 ? 1.5 : 0.5), // Garis lebih tebal agar warna terlihat
      opacity: 0.9 // Opacity tinggi agar warna menyolok
    };
  };

  const createDisasterIcon = (t: any) => L.divIcon({
    className: "custom-icon",
    html: `<div style="background-color: ${t.color}; width: 22px; height: 22px; border-radius: 50%; border: 2px solid white; display: flex; align-items: center; justify-content: center; color: white; font-size: 10px;"><i class="${t.icon}"></i></div>`,
    iconSize: [22, 22], iconAnchor: [11, 11]
  });

  const createCategoryIcon = (color: string, icon: string) => L.divIcon({
    className: "custom-marker",
    html: `<div style="background-color: ${color}; width: 24px; height: 24px; border-radius: 50%; border: 2px solid white; display: flex; align-items: center; justify-content: center; color: white; font-size: 10px; box-shadow: 0 2px 5px rgba(0,0,0,0.2);"><i class="fa-solid ${icon}"></i></div>`,
    iconSize: [24, 24], iconAnchor: [12, 12]
  });

  const categories = ["Kerawanan Bencana", "Administrasi", "Hidrologi", "Transportasi", "Infrastruktur", "Topografi", "Tata Guna Lahan", "Bencana", "Lingkungan", "Informasi"];
  const categoryDescriptions: Record<string, string> = {
    Administrasi: "Batas wilayah pemerintahan dan desa.",
    Hidrologi: "Sungai, badan air, waduk, dan saluran irigasi.",
    Transportasi: "Jaringan jalan dan ruas resmi.",
    Infrastruktur: "Bangunan, fasilitas umum, dan perlengkapan jalan.",
    Topografi: "Kontur, elevasi, dan jenis tanah.",
    "Tata Guna Lahan": "Pola ruang RTRW dan tutupan/pemanfaatan lahan.",
    Bencana: "Indikator bahaya dan kerentanan tambahan.",
    Lingkungan: "Hutan, taman, dan area alami.",
    Informasi: "Nama tempat dan laporan masyarakat."
  };
  const layerDescriptions: Record<string, string> = {
    krb_esmap: "",
    krb_banjir: "",
    krb_longsor: "",
    krb_gunungapi: "",
    bahaya_banjir: "BNPB InaRISK: indeks bahaya, bukan zonasi RTRW.",
    bahaya_longsor: "BNPB InaRISK: indeks bahaya tanah longsor.",
    bahaya_cuaca: "BNPB InaRISK: indeks bahaya cuaca ekstrem.",
    sungai_garis_kab: "Garis sungai detail dari data kabupaten.",
    sungai_area_kab: "Badan sungai berbentuk area dari data kabupaten.",
    sungai_lokal: "Data sungai lokal, berbeda dari jaringan ESMap.",
    hydro_esmap: "ESMap: jaringan sungai dengan metadata sub-DAS.",
    jalan_all: "Gabungan jaringan jalan hasil integrasi data OSM.",
    jalan_ruas_simtaru: "Ruas jalan resmi SIMTARU dengan kelas jalan.",
    jalan_kab: "Subset jalan yang berstatus kabupaten.",
    jalan_prov: "Subset jalan yang berstatus provinsi.",
    bangunan: "Bangunan dari GeoJSON lokal.",
    bangunan_area_new: "Bangunan detail berbentuk area.",
    bangunan_titik_new: "Bangunan detail berbentuk titik.",
    pr_tanaman_pangan: "Pola ruang RTRW untuk tanaman pangan.",
    pr_permukiman_perdesaan: "Pola ruang RTRW permukiman perdesaan.",
    pr_permukiman_perkotaan: "Pola ruang RTRW permukiman perkotaan."
  };

  const renderLegend = () => {
    return (
      <div className="absolute bottom-5 left-5 z-[1000] bg-white/95 backdrop-blur-sm p-3 rounded-lg shadow-lg border border-slate-200 max-w-[200px] max-h-[300px] overflow-y-auto scrollbar-hide">
        <h4 className="font-black text-[10px] text-slate-500 uppercase tracking-widest mb-2 border-b border-slate-100 pb-1">Legenda Peta</h4>
        <div className="space-y-3">
          {/* Legenda DEM hanya tampil saat basemap elevasi dipilih */}
          {basemapId === "dem-banjarnegara" && (
            <div>
              <span className="block text-[9px] font-bold text-slate-700 mb-1">Elevasi (m dpl)</span>
              <div
                className="h-3 w-full rounded-sm border border-slate-300"
                style={{ background: `linear-gradient(to top, ${DEM_COLOR_STOPS.map(([p, c]) => `rgb(${c.join(",")}) ${p * 100}%`).join(", ")})` }}
              />
              <div className="flex justify-between text-[8px] text-slate-500 mt-0.5">
                <span>20</span><span>1200</span><span>2384</span>
              </div>
              <span className="block text-[8px] text-slate-400 mt-1">⛰️ Klik peta untuk elevasi titik</span>
            </div>
          )}
          {/* Legend Tanah */}
          {selected.includes("tanah") && (
            <div>
              <span className="block text-[9px] font-bold text-slate-700 mb-1">Jenis Tanah</span>
              <div className="grid grid-cols-1 gap-1">
                {[
                  { l: "Aluvial", c: "#78716c" }, { l: "Andosol", c: "#262626" },
                  { l: "Latosol", c: "#b91c1c" }, { l: "Regosol", c: "#facc15" },
                  { l: "Grumosol", c: "#4b5563" }, { l: "Mediteran", c: "#ef4444" },
                  { l: "Litosol", c: "#854d0e" }, { l: "Podsolik", c: "#d97706" }
                ].map(i => (
                  <div key={i.l} className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{backgroundColor: i.c}}></span>
                    <span className="text-[9px] text-slate-600 font-medium">{i.l}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Legend Kontur */}
          {(selected.includes("kontur") || selected.includes("kontur_full")) && (
            <div>
              <span className="block text-[9px] font-bold text-slate-700 mb-1">Ketinggian (mdpl)</span>
              <div className="grid grid-cols-1 gap-1">
                {[
                  { l: "> 2000m", c: "#7f1d1d" }, { l: "1500 - 2000m", c: "#dc2626" },
                  { l: "1000 - 1500m", c: "#ea580c" }, { l: "750 - 1000m", c: "#f97316" },
                  { l: "500 - 750m", c: "#fbbf24" }, { l: "250 - 500m", c: "#facc15" },
                  { l: "100 - 250m", c: "#4ade80" }, { l: "< 100m", c: "#22c55e" }
                ].map(i => (
                  <div key={i.l} className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{backgroundColor: i.c}}></span>
                    <span className="text-[9px] text-slate-600 font-medium">{i.l}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Legend Bencana */}
          {Object.keys(selectedDisasters).some(k => selectedDisasters[k]) && (
            <div>
              <span className="block text-[9px] font-bold text-slate-700 mb-1">Jenis Bencana</span>
              <div className="grid grid-cols-1 gap-1">
                {DISASTER_TYPES.map(t => (
                   <div key={t.id} className="flex items-center gap-1.5">
                    <div className="w-3 h-3 rounded-full flex items-center justify-center text-[6px] text-white" style={{backgroundColor: t.color}}>
                      <i className={t.icon}></i>
                    </div>
                    <span className="text-[9px] text-slate-600 font-medium">{t.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

           {/* Legend Bahaya Banjir & Cuaca */}
           {(selected.includes("bahaya_banjir") || selected.includes("bahaya_cuaca") || selected.includes("bahaya_longsor")) && (
            <div>
              <span className="block text-[9px] font-bold text-slate-700 mb-1">Indeks Bahaya (BNPB)</span>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-full h-2 rounded-sm shrink-0 bg-gradient-to-r from-[#38a800] via-[#ffff00] to-[#ff0000]"></span>
                </div>
                <div className="flex justify-between text-[8px] text-slate-500 font-medium">
                  <span>Rendah</span>
                  <span>Sedang</span>
                  <span>Tinggi</span>
                </div>
              </div>
            </div>
          )}

          {/* Legend Titik Penting (POI) */}
          {selected.includes("titik_penting") && (
            <div>
              <span className="block text-[9px] font-bold text-slate-700 mb-1">Titik Penting</span>
              <div className="grid grid-cols-1 gap-1">
                {[
                  ["🚦", "Lampu Lalu Lintas"], ["🚉", "Perlintasan Kereta"], ["⛽", "SPBU"],
                  ["🕌", "Tempat Ibadah"], ["📡", "Menara Komunikasi"], ["📍", "Lainnya"],
                ].map(([e, l]) => (
                  <div key={l} className="flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-red-600 border border-white flex items-center justify-center text-[7px] shrink-0">{e}</span>
                    <span className="text-[9px] text-slate-600 font-medium">{l}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Legend Jalan Ruas SIMTARU */}
          {selected.includes("jalan_ruas_simtaru") && (
            <div>
              <span className="block text-[9px] font-bold text-slate-700 mb-1">Jalan Ruas (Kelas)</span>
              <div className="grid grid-cols-1 gap-1">
                {[
                  { l: "Nasional", c: "#b91c1c" }, { l: "Provinsi", c: "#ea580c" },
                  { l: "Kabupaten", c: "#ca8a04" }, { l: "Lainnya", c: "#a16207" },
                ].map(i => (
                  <div key={i.l} className="flex items-center gap-1.5">
                    <span className="w-3.5 h-0 shrink-0 border-t-2" style={{ borderColor: i.c }}></span>
                    <span className="text-[9px] text-slate-600 font-medium">{i.l}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Legend Batas Kecamatan Resmi */}
          {selected.includes("batas_kec_simtaru") && (
            <div>
              <span className="block text-[9px] font-bold text-slate-700 mb-1">Batas Kecamatan</span>
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-0 shrink-0 border-t-2 border-dashed" style={{ borderColor: "#334155" }}></span>
                <span className="text-[9px] text-slate-600 font-medium">Batas resmi SIMTARU</span>
              </div>
            </div>
          )}

          {/* Legend Kerawanan Bencana (KRB RTRW) */}
          {(selected.includes("krb_banjir") || selected.includes("krb_longsor") || selected.includes("krb_gunungapi")) && (
            <div>
              <span className="block text-[9px] font-bold text-slate-700 mb-1">Kerawanan Bencana (RTRW)</span>
              <div className="grid grid-cols-1 gap-1">
                {[
                  { l: "Tingkat Tinggi / KRB III", c: "#7f1d1d" },
                  { l: "Tingkat Sedang / KRB II", c: "#9a3412" },
                  { l: "Tingkat Rendah / KRB I", c: "#a16207" },
                  { l: "Multi-bencana (garis putus)", c: "#334155" },
                ].map(i => (
                  <div key={i.l} className="flex items-center gap-1.5">
                    <span className="w-3 h-2.5 rounded-sm shrink-0" style={{backgroundColor: i.c, opacity: 0.75}}></span>
                    <span className="text-[9px] text-slate-600 font-medium">{i.l}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Default Layers */}
          {selected.filter(s => !["tanah", "kontur", "bahaya_banjir", "bahaya_cuaca", "bahaya_longsor"].includes(s)).map(s => {
             const l = LAYERS_CONFIG.find(x => x.id === s);
             if(!l) return null;
             return (
               <div key={s} className="flex items-center gap-1.5">
                  <div className="w-3 h-3 flex items-center justify-center text-[7px]" style={{color: l.color}}>
                    <i className={`fa-solid ${l.icon}`}></i>
                  </div>
                  <span className="text-[9px] text-slate-600 font-medium">{l.name}</span>
               </div>
             )
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="flex w-full h-[calc(100vh-48px)] overflow-hidden absolute inset-0">
      {/* SIDEBAR KIRI - LAYERS (STATIS) */}
      <aside className="w-80 bg-white border-r border-slate-200 shadow-xl z-20 flex flex-col h-full shrink-0 relative">
        <div className="p-5 border-b shrink-0 bg-white">
          <h2 className="font-black text-indigo-900 text-lg tracking-tighter uppercase leading-none">Penjelajah Data</h2>
          <p className="text-[10px] text-slate-400 font-bold uppercase mt-1">Sistem Informasi Geografis</p>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6 scrollbar-hide">
          {categories.map((cat: string) => {
            const items = LAYERS_CONFIG.filter(l => l.cat === cat);
            if (items.length === 0) return null;
            const isExpanded = !!expandedCategories[cat];
            const activeCount = items.filter(l => selected.includes(l.id)).length;
            return (
              <section key={cat} className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
                <button
                  type="button"
                  onClick={() => setExpandedCategories(p => ({ ...p, [cat]: !p[cat] }))}
                  className={`w-full flex items-center gap-2 px-3 py-3 text-left transition-colors ${isExpanded ? "bg-indigo-50 text-indigo-800" : "bg-white text-slate-700 hover:bg-slate-50"}`}
                  aria-expanded={isExpanded}
                >
                  <i className={`fa-solid ${isExpanded ? "fa-chevron-down" : "fa-chevron-right"} text-[9px] w-3 text-center`} />
                  <span className="flex-1 text-[10px] font-black uppercase tracking-widest">{cat}</span>
                  {activeCount > 0 && <span className="min-w-5 h-5 px-1 rounded-full bg-indigo-600 text-white text-[9px] font-black flex items-center justify-center">{activeCount}</span>}
                </button>
                {isExpanded && (
                  <div className="px-2 pb-2 pt-1 border-t border-slate-100">
                    <p className="px-2 py-1.5 text-[9px] leading-relaxed text-slate-400">{categoryDescriptions[cat]}</p>
                    <div className="flex flex-col gap-1">
                      {items.map((l: any) => {
                        const description = layerDescriptions[l.id];
                        return (
                          <label key={l.id} title={description} className={`flex items-start gap-2.5 p-2 rounded-lg cursor-pointer transition-all hover:bg-slate-50 ${selected.includes(l.id) ? "bg-indigo-50/60 shadow-sm border border-indigo-100" : "border border-transparent"}`}>
                            <input type="checkbox" checked={selected.includes(l.id)} onChange={() => setSelected((p: any) => p.includes(l.id) ? p.filter((x: any) => x !== l.id) : [...p, l.id])} className="w-3.5 h-3.5 mt-0.5 rounded text-indigo-600 border-slate-300 shrink-0" />
                            <span className="min-w-0 flex-1">
                              <span className={`block text-[11px] font-bold leading-tight ${selected.includes(l.id) ? "text-indigo-800" : "text-slate-600"}`}>{l.name}</span>
                              {description && <span className="block mt-0.5 text-[9px] leading-tight text-slate-400">{description}</span>}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="p-3 border-t bg-slate-50 shrink-0 flex flex-col gap-2">
          <div className="flex justify-between items-center"><span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">Banjarnegara</span><span className="text-[9px] font-mono font-bold text-indigo-600 uppercase">{mousePos}</span></div>
          <button onClick={() => window.location.reload()} className="w-full py-2 bg-indigo-600 text-white text-[9px] font-black uppercase rounded-lg hover:bg-indigo-700 transition-all shadow-sm flex items-center justify-center gap-2"><i className="fa-solid fa-arrows-to-dot"></i> Reset Center</button>
          <button onClick={() => setIsIrbiOpen(true)} className="w-full py-2 bg-orange-500 text-white text-[9px] font-black uppercase rounded-lg hover:bg-orange-600 transition-all shadow-sm flex items-center justify-center gap-2"><i className="fa-solid fa-chart-pie"></i> Dashboard IRBI</button>
        </div>
      </aside>

      {/* IRBI DASHBOARD MODAL */}
      {isIrbiOpen && <IrbiDashboard onClose={() => setIsIrbiOpen(false)} />}

      {/* MAIN MAP AREA */}
      <main className="flex-1 relative h-full bg-[#0b0f14]">
        {renderLegend()}
        <MapContainer
          center={[-7.36, 109.72]}
          zoom={11.45}
          minZoom={10}
          maxZoom={18}
          maxBounds={[[-7.6, 109.3], [-7.1, 110.0]]}
          className="h-full w-full"
          zoomControl={true}
          zoomSnap={0.05}
          zoomDelta={0.05}
        >
          <DemElevationLayer enabled={basemapId === "dem-banjarnegara"} />

          <Controller setPos={setMousePos} />
          <MapViewportOffset />

          {/* Removed dashed boundary lines - using peta_desa (blue) only */}

          {selected.map(id => {
            const d = dataCache[id]; const cfg = LAYERS_CONFIG.find(l=>l.id===id);
            if (!cfg) return null;

            if (cfg.type === "arcgis_image" && cfg.url && cfg.bounds) {
              // Ensure bounds are valid LatLngTuple[]
              const bounds = cfg.bounds as L.LatLngBoundsExpression;
              return <ImageOverlay key={id} url={cfg.url} bounds={bounds} opacity={0.5} zIndex={500} />;
            }

            // Layer raster XYZ lokal (HAND, genangan Sentinel-1 dari ESMap)
            if (cfg.type === "raster_tiles" && cfg.url) {
              return (
                <TileLayer
                  key={id}
                  url={cfg.url}
                  opacity={(cfg.opacity as number) ?? 0.75}
                  minZoom={cfg.minZoom}
                  maxZoom={19}
                  pane="overlayPane"
                />
              );
            }

            if ((id === "rambu" || id === "pju") && d && d.features) {
              return (
                <MarkerClusterGroup
                    key={id}
                    chunkedLoading
                    maxClusterRadius={60}
                    spiderfyOnMaxZoom={true}
                    disableClusteringAtZoom={17}
                >
                  {d.features.map((f: any, i: number) => {
                    const coords = f.geometry.coordinates;
                    // GeoJSON is [lng, lat], Leaflet Marker is [lat, lng]
                    return (
                      <Marker
                        key={`${id}-${i}`}
                        position={[coords[1], coords[0]]}
                        icon={L.divIcon({
                          className: "custom-div-icon",
                          html: `<div style="background-color:${cfg.color};width:10px;height:10px;border-radius:50%;border:1px solid white;"></div>`,
                          iconSize: [10, 10],
                          iconAnchor: [5, 5]
                        })}
                        eventHandlers={{
                          click: () => {
                            setSelectedFeature({
                              title: cfg.name,
                              type: "Informasi Layer",
                              properties: f.properties,
                              desc: f.properties.nama || f.properties.keterangan || "Infrastruktur Jalan"
                            });
                          }
                        }}
                      >
                         <Popup>
                            <div className="text-xs font-sans">
                              <b>{cfg.name}</b><br/>
                              {f.properties.nama}<br/>
                            </div>
                         </Popup>
                      </Marker>
                    );
                  })}
                </MarkerClusterGroup>
              );
            }

            if (!d) return null;
            return <GeoJSON key={id} data={d}
              pointToLayer={(f: any, l: any) => {
                // Titik penting: simbol + label per kategori POI
                if (id === "titik_penting") {
                  const tp = f?.properties?.type || "";
                  const icons: Record<string, string> = {
                    traffic_signals: "🚦", level_crossing: "🚉", fuel: "⛽",
                    place_of_worship: "🕌", hospital: "🏥", clinic: "🏥", police: "🚓",
                    atm: "🏧", restaurant: "🍽️", hotel: "🏨", post_office: "📮",
                    communications_t: "📡", tower: "🗼", street_lamp: "💡", parking: "🅿️",
                  };
                  const labels: Record<string, string> = {
                    traffic_signals: "Lampu Lalu Lintas", level_crossing: "Perlintasan Kereta",
                    fuel: "SPBU", place_of_worship: "Tempat Ibadah", communications_t: "Menara Komunikasi",
                    atm: "ATM", restaurant: "Restoran", tower: "Menara", police: "Polisi",
                    clinic: "Klinik", crossing: "Penyeberangan", information: "Informasi", parking: "Parkir",
                    hotel: "Hotel", hospital: "Rumah Sakit", food_court: "Pusat Jajanan",
                    post_office: "Kantor Pos", internet_cafe: "Warnet", social_facility: "Fasilitas Sosial",
                    blood_bank: "Bank Darah", buffer_stop: "Batas Rel", street_lamp: "Lampu Jalan",
                  };
                  return L.circleMarker(l, {
                    radius: 6, color: "#ffffff", weight: 1.5, fillColor: "#dc2626", fillOpacity: 0.95,
                  }).bindTooltip(`${icons[tp] || "📍"} ${labels[tp] || tp}${f?.properties?.name ? ` — ${f.properties.name}` : ""}`, { direction: "top" });
                }
                return L.circleMarker(l,{radius:5,fillColor:cfg.color,color:"#fff",weight:1,fillOpacity:0.8});
              }}
              style={(f: any) => {
                if (id === "kontur") return getContourStyle(f);
                if (id === "tanah") return getSoilStyle(f);
                if (id === "sungai_garis_kab") return { color: "#3b82f6", weight: 1.5, opacity: 0.8, smoothFactor: 0, noClip: true };
                // Zona kerawanan: gunakan warna layer yang sama untuk peta dan legenda.
                if (id === "krb_banjir" || id === "krb_longsor" || id === "krb_gunungapi") {
                  const t = (f?.properties?.tingkat || "").toString().toLowerCase();
                  const base = id === "krb_banjir" ? "#facc15" : id === "krb_longsor" ? "#fb923c" : "#dc2626";
                  const outline = id === "krb_banjir" ? "#ca8a04" : id === "krb_longsor" ? "#ea580c" : "#b91c1c";
                  const opacity = t.includes("tinggi") || t.includes("iii") ? 0.55 : t.includes("sedang") || t.includes("ii") ? 0.45 : 0.38;
                  return { color: outline, fillColor: base, weight: 0.6, opacity: 0.9, fillOpacity: opacity };
                }
                // ESMap adalah indikasi hidrologis, bukan zonasi RTRW: gunakan arsiran transparan.
                if (id === "krb_esmap") {
                  return {
                    color: "#0891b2",
                    fillColor: "#67e8f9",
                    weight: 2,
                    opacity: 0.9,
                    dashArray: "6 5",
                    fillOpacity: 0.12,
                  };
                }
                if (id === "bangunan_area_new") {
                  return { color: "#f8fafc", fillColor: "#facc15", weight: 1.2, opacity: 1, fillOpacity: 0.8 };
                }
                if (id === "big_tanah") {
                  const zona = String(f?.properties?.remark || f?.properties?.zona || "").toLowerCase();
                  if (zona.includes("tinggi")) return { color: "#991b1b", fillColor: "#ef4444", weight: 0.8, fillOpacity: 0.55 };
                  if (zona.includes("menengah")) return { color: "#9a3412", fillColor: "#f97316", weight: 0.8, fillOpacity: 0.45 };
                  if (zona.includes("rendah")) return { color: "#166534", fillColor: "#84cc16", weight: 0.8, fillOpacity: 0.4 };
                  return { color: cfg.color, fillColor: cfg.color, weight: 0.8, fillOpacity: 0.4 };
                }
                // Pola ruang SIMTARU terfragmentasi; hilangkan outline antar fragmen agar tidak tampak seperti grid.
                if (id.startsWith("pr_")) return { color: cfg.color, fillColor: cfg.color, weight: 0, stroke: false, fillOpacity: 0.2, smoothFactor: 1.5 };
                // Bangunan ESMap: abu-abu
                // ESMap: sungai utama tebal, anak sungai tipis putus-putus
                if (id === "hydro_esmap") {
                  const kategori = f?.properties?.kategori;
                  if (kategori === "anak_sungai") return { color: "#60a5fa", weight: 1, opacity: 0.7, dashArray: "3 4" };
                  return { color: "#2563eb", weight: 2.5, opacity: 0.9 };
                }
                if (id === "sungai_area_kab") return { color: "#0ea5e9", fillColor: "#0ea5e9", fillOpacity: 0.5, weight: 0 };
                if (id === "danau_new") return { color: "#0c4a6e", fillColor: "#0c4a6e", fillOpacity: 0.6, weight: 0 };
                if (id === "pemukiman") return { color: "#f97316", fillColor: "#f97316", fillOpacity: 0.5, weight: 0.5 };
                if (id === "bangunan_area_new") return { color: "#f8fafc", fillColor: "#facc15", fillOpacity: 0.8, weight: 1.2, opacity: 1 };
                if (id === "ibadah_new") return { color: "#7e22ce", fillColor: "#7e22ce", fillOpacity: 0.8, weight: 0.5 };
                if (id === "sawah_new") return { color: "#4ade80", fillColor: "#4ade80", fillOpacity: 0.4, weight: 0 };
                if (id === "ladang_new") return { color: "#84cc16", fillColor: "#84cc16", fillOpacity: 0.4, weight: 0 };
                if (id === "kebun_new") return { color: "#166534", fillColor: "#166534", fillOpacity: 0.4, weight: 0 };
                if (id === "tambang_new") return { color: "#1f2937", fillColor: "#1f2937", fillOpacity: 0.6, weight: 0 };
                // Jalan ruas SIMTARU: tebal per kelas jalan
                if (id === "jalan_ruas_simtaru") {
                  const rm = (f?.properties?.REMARK || f?.properties?.remark || "").toString().toLowerCase();
                  if (rm.includes("nasional")) return { color: "#b91c1c", weight: 4, opacity: 0.9 };
                  if (rm.includes("provinsi")) return { color: "#ea580c", weight: 3, opacity: 0.85 };
                  if (rm.includes("kabupaten")) return { color: "#ca8a04", weight: 2.5, opacity: 0.8 };
                  return { color: "#a16207", weight: 1.8, opacity: 0.7 };
                }
                // Batas kecamatan resmi: garis putus-putus gelap
                if (id === "batas_kec_simtaru") return { color: "#334155", weight: 2.5, opacity: 0.85, dashArray: "8 6", fill: false };
                if (id === "desa") return { color: cfg.color, weight: 0.7, opacity: 0.65, fillOpacity: 0.05, fillColor: cfg.color };
                return { color: cfg.color, weight: 1.5, opacity: 0.8, fillOpacity: 0.1, fillColor: cfg.color };
              }}
              onEachFeature={(f: any, l: any) => {
                l.on("click", () => {
                  setSelectedFeature({
                    title: cfg.name,
                    type: "Informasi Layer",
                    properties: f.properties,
                    desc: f.properties.Nama_Desa_ || f.properties.name || f.properties.MACAM_TANA || "Data Geospasial"
                  });
                });
                if(f.properties) l.bindPopup(id === "hydro_esmap"
                  ? `<div class="text-xs font-sans"><b>${f.properties.nama || "Sungai"}</b><br/>Kategori: ${f.properties.kategori || "-"}${f.properties.orde ? `<br/>Orde: ${f.properties.orde}` : ""}${f.properties.panjang_km ? `<br/>Panjang: ${f.properties.panjang_km} km` : ""}${f.properties.sub_das ? `<br/>Sub-DAS: ${f.properties.sub_das}` : ""}</div>`
                  : id === "titik_penting"
                  ? `<div class="text-xs font-sans"><b>${f.properties.name || "Titik Penting"}</b><br/>Kategori: ${f.properties.type || "-"}${f.properties.religion ? `<br/>Agregama: ${f.properties.religion}` : ""}</div>`
                  : id === "jalan_ruas_simtaru"
                  ? `<div class="text-xs font-sans"><b>${f.properties.NAMOBJ || "Jalan"}</b><br/>Kelas: ${f.properties.REMARK || "-"}${f.properties.panjang_km_geo ? `<br/>Panjang: ${f.properties.panjang_km_geo} km` : ""}</div>`
                  : id === "bangunan_area_new"
                  ? `<div class="text-xs font-sans"><b>Area Bangunan (Detail)</b><br/>${f.properties.NAMOBJ || f.properties.name || f.properties.jenis || "Bangunan"}</div>`
                  : id === "batas_kec_simtaru"
                  ? `<div class="text-xs font-sans"><b>Kecamatan ${f.properties.kecamatan || f.properties.NAMOBJ || "-"}</b><br/>Batas administrasi resmi</div>`
                  : id.startsWith("pr_")
                  ? `<div class="text-xs font-sans"><b>${f.properties.NAMOBJ || cfg.name}</b><br/>Kawasan Pola Ruang RTRW${f.properties.luas_ha ? `<br/>Luas: ${Number(f.properties.luas_ha).toFixed(1)} ha` : ""}${f.properties.desa ? `<br/>Desa: ${f.properties.desa}` : ""}</div>`
                  : id === "krb_banjir" || id === "krb_longsor" || id === "krb_gunungapi"
                  ? `<div class="text-xs font-sans"><b>Kawasan Rawan ${f.properties.kategori || "Bencana"}</b><br/>Tingkat: <b>${f.properties.tingkat || "-"}</b>${f.properties.desa ? `<br/>Desa: ${f.properties.desa}` : f.properties.desa_list ? `<br/>Desa: ${f.properties.desa_list}` : ""}${f.properties.kecamatan ? `, Kec. ${f.properties.kecamatan}` : f.properties.kecamatan_list ? `<br/>Kecamatan: ${f.properties.kecamatan_list}` : ""}${f.properties.luas_ha ? `<br/>Luas: ${Number(f.properties.luas_ha).toFixed(1)} ha` : ""}${f.properties.fitur_asal ? `<br/>Fitur sumber: ${f.properties.fitur_asal}` : ""}${f.properties.kombinasi ? `<br/><i>Kombinasi: ${f.properties.kombinasi}</i>` : ""}</div>`
                  : `<div class="text-xs font-sans"><b>${cfg.name}</b><br/>${f.properties.Nama_Desa_||f.properties.name||f.properties.MACAM_TANA||f.properties.HEIGHT||"Data"}</div>`)
              }}
            />;
          })}

          {DISASTER_YEARS.map(year => {
            const dynamicMatches = dynamicMarkers.filter(m => m.category === "bencana" && String(m.year) === year);
            const reportMatches = year === "2026" ? reports : [];
            const d = dataCache[`bencana-banjarnegara-${year}.normalized.geojson`];

            const staticLayers = d ? DISASTER_TYPES.map(type => {
              if (!selectedDisasters[`${year}-${type.id}`]) return null;
              return <GeoJSON key={`static-${year}-${type.id}`} data={d}
                filter={(f: any) => {
                  return canonicalDisasterType(f.properties) === type.label;
                }}
                pointToLayer={(f: any, latlng: L.LatLng) => L.marker(latlng, { icon: createCategoryIcon(DISASTER_MAP[type.label]?.color || "#64748b", DISASTER_MAP[type.label]?.icon || "fa-triangle-exclamation"), zIndexOffset: 1000 })}
                onEachFeature={(f,l) => {
                  l.on("click", () => {
                    setSelectedFeature({
                      title: type.label,
                      type: `Bencana ${year}`,
                      properties: { ...f.properties, ...findRichHistoricalProperties(f, dataCache[`bencana-banjarnegara-${year}.archive.geojson`], year) },
                      desc: firstDisasterValue(f.properties.event_type, f.properties.event_type_raw, f.properties.description) || "Kejadian Bencana"
                    });
                  });
                  if(f.properties) l.bindPopup(`<div class="text-xs font-sans"><b>${type.label} (${year})</b><br/>${f.properties.event_date || "Tanggal tidak tersedia"}<br/>${f.properties.location || "Lokasi tidak tersedia"}</div>`)
                }}
              />;
            }) : null;

            const dynamicLayers = dynamicMatches.map(m => {
              const typeId = DISASTER_TYPES.find(t => t.label === m.icon || t.keywords.some(k => m.name.toLowerCase().includes(k)))?.id || "longsor";
              const isTypeSelected = !!selectedDisasters[`${year}-${typeId}`];
              if (!isTypeSelected) return null;
              const geom = JSON.parse(m.geometry);
              const config = DISASTER_MAP[m.icon] || DISASTER_MAP["Longsor"];

              const clickHandler = {
                click: () => setSelectedFeature({
                  title: m.name,
                  type: `Bencana ${year} (Live)`,
                  properties: { ...m, geometry: undefined },
                  desc: m.description
                })
              };

              if (m.type === "Point") return <Marker key={`dyn-dis-${m.id}`} position={[m.lat, m.lng]} icon={createCategoryIcon(m.color || config.color, config.icon)} eventHandlers={clickHandler}><Popup><div className="text-xs"><b>{m.name} ({year})</b><br/>{m.description}</div></Popup></Marker>;
              if (m.type === "LineString") return <Polyline key={`dyn-dis-${m.id}`} positions={geom.coordinates.map((c: any) => [c[1], c[0]])} color={m.color || config.color} weight={4} eventHandlers={clickHandler}><Popup><div className="text-xs"><b>{m.name} ({year})</b><br/>{m.description}</div></Popup></Polyline>;
              if (m.type === "Polygon") return <Polygon key={`dyn-dis-${m.id}`} positions={geom.coordinates.map((c: any) => [c[1], c[0]])} color={m.color || config.color} fillOpacity={0.4} eventHandlers={clickHandler}><Popup><div className="text-xs"><b>{m.name} ({year})</b><br/>{m.description}</div></Popup></Polygon>;
              return null;
            });

            const reportLayers = reportMatches.map(r => {
              const typeId = DISASTER_TYPES.find(t => t.label === r.type || r.type.toLowerCase().includes(t.id))?.id || "longsor";
              const isTypeSelected = !!selectedDisasters[`${year}-${typeId}`];
              if (!isTypeSelected) return null;
              const config = DISASTER_MAP[r.type] || DISASTER_MAP["Longsor"];
              return (
                <Marker key={`report-explorer-${r.id}`} position={[r.lat, r.lng]}
                  icon={L.divIcon({ className: "report-marker", html: `<div style="background-color:${config.color};width:24px;height:24px;border-radius:50%;border:2px solid white;display:flex;align-items:center;justify-content:center;color:white;box-shadow:0 2px 5px rgba(0,0,0,0.3);"><i class="fa-solid ${config.icon} text-[8px]"></i></div>`, iconSize: [24, 24], iconAnchor: [12, 12] })}
                  eventHandlers={{
                    click: () => setSelectedFeature({
                      title: `Laporan: ${r.type}`,
                      type: "Laporan Masyarakat",
                      properties: r,
                      desc: r.desc
                    })
                  }}
                >
                  <Popup><div className="p-1 font-sans"><div className="flex justify-between items-center mb-1"><span className="font-black text-[10px] uppercase text-indigo-900">{r.type}</span><span className={`text-[7px] font-black px-1 py-0.5 rounded ${r.status==='Ditangani'?'bg-green-100 text-green-600':'bg-red-100 text-red-600'}`}>{r.status}</span></div><p className="text-[9px] text-slate-500 italic">"{r.desc}"</p><p className="text-[8px] font-bold text-slate-400 mt-2 uppercase">{r.village}</p></div></Popup>
                </Marker>
              );
            });

            return <div key={`year-group-${year}`}>{staticLayers}{dynamicLayers}{reportLayers}</div>;
          })}

          {selected.includes("laporan") && reports.map(r => {
            const config = DISASTER_MAP[r.type] || { color: "#6366f1", icon: "fa-triangle-exclamation" };
            return (
              <Marker key={`live-report-${r.id}`} position={[r.lat, r.lng]}
                icon={createCategoryIcon(config.color, config.icon)}
                eventHandlers={{
                  click: () => setSelectedFeature({
                    title: `Laporan: ${r.type}`,
                    type: "Laporan Masyarakat",
                    properties: r,
                    desc: r.desc
                  })
                }}
              >
                <Popup><div className="p-1 font-sans"><h4 className="font-black uppercase text-[10px] text-indigo-900">LAPORAN: {r.type}</h4><p className="text-[9px] text-slate-600 mt-1 italic">"{r.desc}"</p><p className="text-[8px] font-black text-indigo-600 mt-2 uppercase">{r.status}</p></div></Popup>
              </Marker>
            );
          })}

          {dynamicMarkers.map(m => {
            if (m.category === "bencana") return null;
            if (!selected.includes(m.category)) return null;
            const cfg = LAYERS_CONFIG.find(l => l.id === m.category);
            const geom = JSON.parse(m.geometry);

            const clickHandler = {
              click: () => setSelectedFeature({
                title: m.name,
                type: cfg?.name || "Lokasi Penting",
                properties: { ...m, geometry: undefined },
                desc: m.description
              })
            };

            if (m.type === "Point") return <Marker key={`dyn-${m.id}`} position={[m.lat, m.lng]} icon={createCategoryIcon(m.color || cfg?.color || "#6366f1", m.icon || cfg?.icon || "fa-location-dot")} eventHandlers={clickHandler}><Popup><div className="p-1 font-sans"><h4 className="font-black uppercase text-[10px] text-indigo-900">{m.name}</h4><p className="text-[8px] font-bold text-slate-400 uppercase mt-0.5">{cfg?.name || 'Titik Lokasi'}</p><p className="text-[9px] text-slate-600 mt-2 italic">"{m.description}"</p></div></Popup></Marker>;
            if (m.type === "LineString") return <Polyline key={`dyn-${m.id}`} positions={geom.coordinates.map((c: any) => [c[1], c[0]])} color={m.color || cfg?.color || "#6366f1"} weight={4} eventHandlers={clickHandler}><Popup><div className="p-1 font-sans"><h4 className="font-black uppercase text-[10px] text-indigo-900">{m.name}</h4><p className="text-[9px] text-slate-600 mt-2 italic">"{m.description}"</p></div></Popup></Polyline>;
            if (m.type === "Polygon") return <Polygon key={`dyn-${m.id}`} positions={geom.coordinates.map((c: any) => [c[1], c[0]])} color={m.color || cfg?.color || "#6366f1"} fillOpacity={0.4} eventHandlers={clickHandler}><Popup><div className="p-1 font-sans"><h4 className="font-black uppercase text-[10px] text-indigo-900">{m.name}</h4><p className="text-[9px] text-slate-600 mt-2 italic">"{m.description}"</p></div></Popup></Polygon>;
            return null;
          })}

          {/* CONTROLS AT THE END */}
          <ScaleControl position="bottomright" />
          <BaseLayerSync
            onChange={(name) => {
              const selected = BASEMAP_CATALOG.find((basemap) => basemap.name === name);
              setBasemapId(selected?.id ?? "auto");
            }}
          />
          <LayersControl position="topleft">
            <LayersControl.BaseLayer checked={basemapId === "auto"} name="Otomatis (Fallback)">
              <TileLayer url={automaticBasemap.url} attribution={automaticBasemap.attribution} />
            </LayersControl.BaseLayer>
            {BASEMAP_CATALOG.map((basemap) => (
              <LayersControl.BaseLayer key={basemap.id} checked={basemapId === basemap.id} name={basemap.name}>
                <TileLayer
                  url={basemap.url}
                  attribution={basemap.attribution}
                  maxNativeZoom={basemap.maxNativeZoom}
                  {...(basemap.maxZoom ? { maxZoom: basemap.maxZoom } : {})}
                  {...(basemap.subdomains ? { subdomains: basemap.subdomains } : {})}
                />
              </LayersControl.BaseLayer>
            ))}
            <LayersControl.Overlay name="Satelit">
              <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />
            </LayersControl.Overlay>
            <LayersControl.Overlay name={`NASA GIBS: True Color (${gibsDate})`}>
              <TileLayer url={gibsModisTrueColorUrl} attribution={gibsAttribution} opacity={0.9} crossOrigin maxZoom={18} maxNativeZoom={9} />
            </LayersControl.Overlay>
            <LayersControl.Overlay name={`NASA GIBS: Curah Hujan IMERG (${gibsDate})`}>
              <TileLayer url={gibsImergRainRateUrl} attribution={gibsAttribution} opacity={0.6} crossOrigin maxZoom={18} maxNativeZoom={6} />
            </LayersControl.Overlay>
          </LayersControl>
        </MapContainer>
      </main>

      {/* SIDEBAR KANAN (POPUP) - BENCANA & INFO */}
      <div className="absolute top-4 right-4 z-[1000] flex flex-col items-end gap-2 pointer-events-none">
        {!isPanelOpen && (
          <button
            onClick={() => setIsPanelOpen(true)}
            className="pointer-events-auto w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-all border border-slate-200"
            title="Buka Panel Riwayat"
          >
            <i className="fa-solid fa-list text-sm"></i>
          </button>
        )}

        <aside className={`pointer-events-auto w-80 bg-white/95 backdrop-blur-md border border-white/40 shadow-2xl rounded-2xl flex flex-col transition-all duration-300 transform origin-top-right ${isPanelOpen ? 'scale-100 opacity-100 translate-y-0' : 'scale-90 opacity-0 -translate-y-4 pointer-events-none'} h-[calc(100vh-140px)]`}>
          <div className="p-5 border-b border-slate-200/50 shrink-0 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img src="/sungai/banjarnegara.png" alt="Logo Banjarnegara" className="h-10 w-auto object-contain drop-shadow-sm" />
              <div className="min-w-0">
                <h2 className={`font-black text-lg tracking-tighter uppercase leading-none ${selectedFeature ? "text-indigo-900" : "text-blue-700"}`}>
                  {selectedFeature ? "Detail Informasi" : "Riwayat Bencana"}
                </h2>
                <p className="text-[10px] text-slate-500 font-bold uppercase mt-1">
                  {selectedFeature ? "Data Atribut Layer" : "Data Kejadian & Laporan"}
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsPanelOpen(false)}
              className="w-9 h-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center shrink-0"
              title="Tutup Panel"
            >
              <i className="fa-solid fa-xmark text-sm"></i>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 scrollbar-hide">
          {!selectedFeature && <InaRiskChart />}
          {selectedFeature ? (
            <div className="space-y-4 animate-in slide-in-from-right duration-300">
              <button onClick={() => setSelectedFeature(null)} className="flex items-center gap-2 text-[10px] font-bold text-red-600 hover:text-red-800 uppercase mb-4 transition-colors">
                <i className="fa-solid fa-arrow-left"></i> Kembali ke Riwayat
              </button>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="font-black text-slate-900 text-lg leading-tight mb-2">{selectedFeature.title}</h3>
                <span className="inline-block px-2 py-1 bg-white rounded text-[9px] font-bold text-slate-600 uppercase border border-slate-200 shadow-sm mb-3">
                  {selectedFeature.type}
                </span>

                {selectedFeature.type.startsWith("Bencana ") && (
                  <div className="space-y-4">
                    {disasterDetailSections(selectedFeature.properties || {}, selectedFeature.type.match(/20\\d{2}/)?.[0] || "").map((section: any) => (
                      <section key={section.title} className="border-t border-slate-200 pt-3 first:border-t-0 first:pt-0">
                        <h4 className="text-[10px] font-black uppercase tracking-wider text-indigo-700 mb-2">{section.title}</h4>
                        <div className="space-y-3">
                          {section.fields.map(([label, value]: [string, any]) => (
                            <div key={label} className="flex flex-col border-b border-slate-200 pb-2 last:border-0">
                              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{label}</span>
                              <span className="text-sm font-medium text-slate-700 break-words whitespace-pre-wrap">{renderDisasterValue(value)}</span>
                            </div>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}

                {!selectedFeature.type.startsWith("Bencana ") && <div className="space-y-3">
                  {Object.entries(selectedFeature.properties || {}).reduce((acc: any[], [key, val]: any) => {
                    if (["geometry", "type", "id", "coordinates", "gx_media_links", "description", "photo"].includes(key)) return acc;

                    const normalizedKey = key.toLowerCase().replace(/_/g, " ").trim();
                    const existingIndex = acc.findIndex((item: any) => item.key.toLowerCase().replace(/_/g, " ").trim() === normalizedKey);

                    if (existingIndex !== -1) {
                      // Jika data sudah ada, pilih yang lebih lengkap/panjang
                      if (val && String(val).length > String(acc[existingIndex].val).length) {
                        acc[existingIndex] = { key, val };
                      }
                    } else {
                      acc.push({ key, val });
                    }
                    return acc;
                  }, []).map(({ key, val }: any) => (
                    <div key={key} className="flex flex-col border-b border-slate-200 pb-2 last:border-0">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">{key.replace(/_/g, " ")}</span>
                      <span className="text-sm font-medium text-slate-700 break-words">{val === null || val === "null" ? "-" : String(val)}</span>
                    </div>
                  ))}
                </div>}
              </div>

              {selectedFeature.type.startsWith("Bencana ") && proxiedDisasterMedia(selectedFeature.properties).length > 0 && (
                <div className="space-y-3">
                  {proxiedDisasterMedia(selectedFeature.properties).map((src, index) => (
                    <div key={src} className="rounded-xl overflow-hidden border border-slate-200 shadow-sm">
                      <img src={src} alt={`Dokumentasi kejadian ${index + 1}`} className="w-full h-auto object-cover" loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                      <div className="p-2 bg-slate-50 text-[9px] text-slate-500 font-bold uppercase text-center border-t border-slate-200">Dokumentasi Lapangan</div>
                    </div>
                  ))}
                </div>
              )}

              {!selectedFeature.type.startsWith("Bencana ") && selectedFeature.properties?.gx_media_links && selectedFeature.properties.gx_media_links !== "null" && (
                <div className="rounded-xl overflow-hidden border border-slate-200 shadow-sm">
                  <img
                    src={selectedFeature.properties.gx_media_links.split(' ').find((url: string) => url.match(/\.(jpeg|jpg|gif|png)$/)) || selectedFeature.properties.gx_media_links}
                    alt="Dokumentasi Kejadian"
                    className="w-full h-auto object-cover"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                  <div className="p-2 bg-slate-50 text-[9px] text-slate-500 font-bold uppercase text-center border-t border-slate-200">
                    Dokumentasi Lapangan
                  </div>
                </div>
              )}

              {/* FOTO RAMBU / PJU (Local) */}
              {selectedFeature.properties?.photo && selectedFeature.properties.photo !== 'NULL' && (
                <div className="rounded-xl overflow-hidden border border-slate-200 shadow-sm mt-4">
                  <img
                    src={`/sungai/perlengkapan/${selectedFeature.properties.photo}`}
                    alt="Foto Alat"
                    className="w-full h-auto object-cover"
                    loading="lazy"
                    decoding="async"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  />
                  <div className="p-2 bg-slate-50 text-[9px] text-slate-500 font-bold uppercase text-center border-t border-slate-200">
                    Foto Kondisi Fisik
                  </div>
                </div>
              )}

            </div>
          ) : (
            <div className="space-y-4">
               <InaRiskChart />
               {/* DEFAULT VIEW - BANJARNEGARA INFO (PINDAH KANAN) */}
               <div className="relative p-4 bg-blue-600 rounded-xl shadow-lg text-white mb-6 overflow-hidden">
                {/* Background Logo Samar */}
                <div className="absolute -right-6 -bottom-6 opacity-10 pointer-events-none">
                  <img src="/sungai/banjarnegara.png" alt="" className="w-32 h-auto" />
                </div>

                <div className="relative z-10">
                  <h3 className="font-black text-lg mb-1">Kabupaten Banjarnegara</h3>
                  <p className="text-[10px] font-medium opacity-90 mb-4">Provinsi Jawa Tengah, Indonesia</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white/10 backdrop-blur-sm p-2 rounded-lg border border-white/20">
                      <span className="block text-[8px] font-bold opacity-70 uppercase">Luas Wilayah</span>
                      <span className="block text-sm font-black">1.069 km²</span>
                    </div>
                    <div className="bg-white/10 backdrop-blur-sm p-2 rounded-lg border border-white/20">
                      <span className="block text-[8px] font-bold opacity-70 uppercase">Jumlah Penduduk</span>
                      <span className="block text-sm font-black">1.03 Juta</span>
                    </div>
                    <div className="bg-white/10 backdrop-blur-sm p-2 rounded-lg border border-white/20 col-span-2">
                      <span className="block text-[8px] font-bold opacity-70 uppercase">Zona Waktu</span>
                      <span className="block text-sm font-black">WIB (UTC+7)</span>
                    </div>
                  </div>
                </div>
              </div>

              {DISASTER_YEARS.map(year => {
                const yearTypes = (year === "2026" ? DISASTER_TYPES_2026 : DISASTER_TYPES)
                  .filter((type, index, types) => types.findIndex(candidate => candidate.id === type.id) === index);
                return (
                <div key={year} className="border border-slate-100 rounded-lg overflow-hidden shadow-sm">
                  <button onClick={() => setExpandedYear(expandedYear === year ? null : year)} className={`w-full flex items-center justify-between p-3 text-[11px] font-black uppercase transition-all ${expandedYear === year ? "bg-blue-50 text-blue-700" : "bg-white text-slate-600 hover:bg-slate-50"}`}>
                    TAHUN {year} <i className={`fa-solid fa-chevron-${expandedYear === year ? 'up' : 'down'} text-[9px]`}></i>
                  </button>
                  {expandedYear === year && (
                    <div className="bg-white p-2 border-t border-slate-50 grid grid-cols-1 gap-1">
                      {yearTypes.map(type => (
                        <label key={`${year}-${type.id}`} className="flex items-center gap-3 p-2 rounded-md cursor-pointer hover:bg-blue-50/50 transition-colors">
                          <input type="checkbox" checked={!!selectedDisasters[`${year}-${type.id}`]} onChange={() => setSelectedDisasters((p: any) => ({ ...p, [`${year}-${type.id}`]: !p[`${year}-${type.id}`] }))} className="w-3.5 h-3.5 rounded text-blue-600 border-slate-300 focus:ring-blue-500" />
                          <span className="text-[11px] font-bold text-slate-700">{type.label}</span>
                          <div className="ml-auto w-5 h-5 rounded-full flex items-center justify-center text-white text-[9px]" style={{backgroundColor: type.color}}>
                            <i className={type.icon}></i>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
              })}
            </div>
          )}
        </div>
        </aside>
      </div>
    </div>
  );
}
