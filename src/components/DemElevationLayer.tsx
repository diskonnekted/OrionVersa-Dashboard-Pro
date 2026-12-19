"use client";

import { useEffect, useState } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";

interface DemGrid {
  bounds: [number, number, number, number];
  cols: number;
  rows: number;
  minElev: number;
  maxElev: number;
  nodata: number;
  grid: number[][];
}

export const DEM_COLOR_STOPS: [number, [number, number, number]][] = [
  [0.0, [49, 130, 78]],
  [0.25, [120, 184, 82]],
  [0.5, [230, 214, 120]],
  [0.75, [196, 143, 84]],
  [1.0, [250, 250, 250]],
];

function elevColor(norm: number): string {
  const value = Math.max(0, Math.min(1, norm));
  for (let i = 0; i < DEM_COLOR_STOPS.length - 1; i += 1) {
    const [p0, c0] = DEM_COLOR_STOPS[i];
    const [p1, c1] = DEM_COLOR_STOPS[i + 1];
    if (value >= p0 && value <= p1) {
      const t = (value - p0) / (p1 - p0);
      const c = c0.map((v, channel) => Math.round(v + t * (c1[channel] - v)));
      return `rgb(${c[0]},${c[1]},${c[2]})`;
    }
  }
  return "rgb(49,130,78)";
}

function sampleElevation(grid: DemGrid, lat: number, lon: number): number | null {
  const [left, bottom, right, top] = grid.bounds;
  if (lon < left || lon > right || lat < bottom || lat > top) return null;

  const fx = ((lon - left) / (right - left)) * (grid.cols - 1);
  const fy = ((top - lat) / (top - bottom)) * (grid.rows - 1);
  const x0 = Math.min(Math.floor(fx), grid.cols - 2);
  const y0 = Math.min(Math.floor(fy), grid.rows - 2);
  const tx = fx - x0;
  const ty = fy - y0;
  const valueAt = (row: number, column: number) => grid.grid[row]?.[column];
  const values = [
    valueAt(y0, x0),
    valueAt(y0, x0 + 1),
    valueAt(y0 + 1, x0),
    valueAt(y0 + 1, x0 + 1),
  ];

  if (values.some((value) => value === undefined || value === grid.nodata)) return null;
  const topValue = values[0]! * (1 - tx) + values[1]! * tx;
  const bottomValue = values[2]! * (1 - tx) + values[3]! * tx;
  return topValue * (1 - ty) + bottomValue * ty;
}

export default function DemElevationLayer({ enabled }: { enabled: boolean }) {
  const map = useMap();
  const [grid, setGrid] = useState<DemGrid | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/sungai/data/dem_grid.json")
      .then((response) => response.json())
      .then((value) => {
        if (alive) setGrid(value);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled || !grid) return;
    const container = map.getContainer();
    const onClickCapture = (event: MouseEvent) => {
      setTimeout(() => {
        const rect = container.getBoundingClientRect();
        const latlng = map.containerPointToLatLng([
          event.clientX - rect.left,
          event.clientY - rect.top,
        ]);
        const elevation = sampleElevation(grid, latlng.lat, latlng.lng);
        if (elevation === null) return;
        const percentage = (elevation - grid.minElev) / (grid.maxElev - grid.minElev);
        L.popup({ className: "dem-elev-popup" })
          .setLatLng(latlng)
          .setContent(
            `<div class="text-xs font-sans leading-relaxed"><b>Elevasi: ${elevation.toFixed(0)} m dpl</b><br/>` +
              `<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${elevColor(percentage)};margin-right:4px"></span>` +
              `Titik: ${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)}<br/>` +
              `<i style="color:#64748b">DEM SRTM 30m (interpolasi)</i></div>`,
          )
          .openOn(map);
      }, 0);
    };
    container.addEventListener("click", onClickCapture, true);
    return () => container.removeEventListener("click", onClickCapture, true);
  }, [enabled, grid, map]);

  useEffect(() => {
    const container = map.getContainer();
    container.style.cursor = enabled ? "crosshair" : "";
    return () => {
      container.style.cursor = "";
    };
  }, [enabled, map]);

  return null;
}
