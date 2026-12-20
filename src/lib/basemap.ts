export interface BasemapSource {
  id: string;
  name: string;
  url: string;
  attribution: string;
  maxNativeZoom: number;
  maxZoom?: number;
  subdomains?: string | string[];
}

export const BASEMAP_SOURCES: BasemapSource[] = [
  {
    id: "google-satellite",
    name: "Google Satelit",
    url: "https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
    attribution: "Citra &copy; Google Maps",
    maxNativeZoom: 20,
    maxZoom: 30,
    subdomains: ["0", "1", "2", "3"],
  },
  {
    id: "esri-imagery",
    name: "Esri Imagery",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
    maxNativeZoom: 18,
    maxZoom: 30,
  },
  {
    id: "esri-street",
    name: "Esri Street",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ",
    maxNativeZoom: 19,
    maxZoom: 30,
  },
  {
    id: "eox-s2cloudless",
    name: "Sentinel-2 Cloudless",
    url: "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg",
    attribution: "&copy; <a href=\"https://s2maps.eu\">Sentinel-2 Cloudless</a> by EOX IT Services",
    maxNativeZoom: 14,
  },
  {
    id: "osm",
    name: "OpenStreetMap",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
    maxNativeZoom: 19,
    subdomains: "abc",
  },
];

const EXPOSEDLAND_FALLBACK_IDS = ["esri-imagery", "google-satellite", "esri-street"];

export const BASEMAP_CATALOG: (BasemapSource & { group: string })[] = [
  { ...BASEMAP_SOURCES.find((source) => source.id === "google-satellite")!, group: "Satelit" },
  {
    id: "esri-topo",
    name: "Esri Topographic",
    group: "Jalan & Umum",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, FAO, USGS, NGA",
    maxNativeZoom: 19,
  },
  {
    id: "osm-hot",
    name: "OSM Humanitarian",
    group: "Jalan & Umum",
    url: "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors, Tiles style by Humanitarian OSM Team",
    maxNativeZoom: 19,
    subdomains: "abc",
  },
  { ...BASEMAP_SOURCES.find((source) => source.id === "esri-imagery")!, group: "Satelit" },
  { ...BASEMAP_SOURCES.find((source) => source.id === "esri-street")!, group: "Jalan & Umum" },
  {
    id: "opentopo",
    name: "OpenTopoMap",
    group: "Topografi & Terrain",
    url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors, SRTM | Style: &copy; OpenTopoMap (CC-BY-SA)",
    maxNativeZoom: 17,
    subdomains: "abc",
  },
  {
    id: "esri-dark-gray",
    name: "Esri Dark Gray",
    group: "Gelap",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, FAO, NOAA, USGS",
    maxNativeZoom: 16,
  },
  {
    id: "dem-banjarnegara",
    name: "DEM Banjarnegara",
    group: "Topografi & Terrain",
    url: "/sungai/data/dem_tiles/{z}/{x}/{y}.png",
    attribution: "DEM SRTM 30m &mdash; NASA/USGS, rendered hypsometric + hillshade",
    maxNativeZoom: 13,
  },
];

export function getBasemapCandidates(mapTheme: "light" | "dark" = "light"): BasemapSource[] {
  if (mapTheme === "light") {
    return EXPOSEDLAND_FALLBACK_IDS.flatMap((id) => {
      const source = BASEMAP_SOURCES.find((candidate) => candidate.id === id);
      return source ? [source] : [];
    });
  }

  const dark = BASEMAP_CATALOG.find((source) => source.id === "esri-dark-gray");
  return dark ? [dark] : [];
}

export function findBasemapById(id: string): BasemapSource | undefined {
  return BASEMAP_CATALOG.find((source) => source.id === id);
}

export function getBasemap(mapTheme: "light" | "dark" = "light"): { url: string; attribution: string } {
  const [primary] = getBasemapCandidates(mapTheme);
  return { url: primary.url, attribution: primary.attribution };
}
