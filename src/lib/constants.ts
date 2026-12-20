/**
 * Satu sumber kebenaran untuk path aplikasi.
 * Nilai ini harus sama dengan `basePath`/`assetPrefix` di next.config.ts.
 */
export const BASE_PATH = "/sungai";
export const DATA_PATH = `${BASE_PATH}/data`;
export const API_PATH = `${BASE_PATH}/api`;
export const SVG_PATH = `${BASE_PATH}/svg`;

/**
 * Tahun arsip bencana yang tersedia di public/data, terbaru lebih dulu.
 * Urutan ini dipakai untuk pemilih tahun; konsumen yang butuh urutan
 * kronologis dapat membalik salinannya.
 */
export const DISASTER_YEARS = [
  "2026",
  "2025",
  "2024",
  "2023",
  "2022",
  "2021",
] as const;

export type DisasterYear = (typeof DISASTER_YEARS)[number];
