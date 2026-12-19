export interface BasemapSource {
  id: string;
  name: string;
  url: string;
  attribution: string;
  maxNativeZoom: number;
  subdomains?: string | string[];
}

export const BASEMAP_SOURCES: BasemapSource[] = [
  {
    id: "esri-street",
    name: "Esri Street",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ",
    maxNativeZoom: 19,
  },
  {
    id: "esri-imagery",
    name: "Esri Imagery",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics",
    maxNativeZoom: 18,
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

export const BASEMAP_CATALOG: (BasemapSource & { group: string })[] = [
  { ...BASEMAP_SOURCES[0], group: "Jalan & Umum" },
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
  { ...BASEMAP_SOURCES[1], group: "Satelit" },
  { ...BASEMAP_SOURCES[2], group: "Satelit" },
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
  const primary = mapTheme === "dark" ? BASEMAP_SOURCES[1] : BASEMAP_SOURCES[0];
  return [primary, ...BASEMAP_SOURCES.filter((source) => source.id !== primary.id)];
}

export function findBasemapById(id: string): BasemapSource | undefined {
  return BASEMAP_CATALOG.find((source) => source.id === id);
}

export function getBasemap(mapTheme: "light" | "dark" = "light"): { url: string; attribution: string } {
  const [primary] = getBasemapCandidates(mapTheme);
  return { url: primary.url, attribution: primary.attribution };
}
