"use client";

import { useEffect, useMemo, useState } from "react";
import L from "leaflet";
import { useMap } from "react-leaflet";
import {
  getBasemapCandidates,
  findBasemapById,
  type BasemapSource,
} from "@/lib/basemap";

const FAIL_THRESHOLD = 4;

type Props = {
  mapTheme?: "light" | "dark";
  basemapId?: string;
  onSourceChange?: (id: string) => void;
};

export default function ResilientTileLayer({
  mapTheme = "light",
  basemapId,
  onSourceChange,
}: Props) {
  const map = useMap();
  const candidates = useMemo<BasemapSource[]>(() => {
    if (basemapId === "dem-banjarnegara") {
      const dem = findBasemapById("dem-banjarnegara");
      return dem ? [dem] : [];
    }
    if (basemapId) {
      const selected = findBasemapById(basemapId);
      return selected
        ? [selected, ...getBasemapCandidates(mapTheme).filter((source) => source.id !== selected.id)]
        : getBasemapCandidates(mapTheme);
    }
    return getBasemapCandidates(mapTheme);
  }, [basemapId, mapTheme]);

  const [index, setIndex] = useState(0);
  const source = candidates[Math.min(index, candidates.length - 1)];

  useEffect(() => {
    setIndex(0);
  }, [basemapId, mapTheme]);

  useEffect(() => {
    if (source && onSourceChange) onSourceChange(source.id);
  }, [onSourceChange, source]);

  useEffect(() => {
    if (!source) return;
    let paneName = "tilePane";
    if (source.id === "dem-banjarnegara") {
      if (!map.getPane("demPane")) {
        const pane = map.createPane("demPane");
        pane.style.zIndex = "350";
      }
      paneName = "demPane";
    }

    const layer = L.tileLayer(source.url, {
      attribution: source.attribution,
      maxNativeZoom: source.maxNativeZoom,
      maxZoom: source.maxZoom,
      subdomains: source.subdomains ?? "abc",
      pane: paneName,
    });
    let failures = 0;
    const isDem = source.id === "dem-banjarnegara";
    const onTileError = () => {
      if (isDem) return;
      failures += 1;
      if (failures >= FAIL_THRESHOLD && index < candidates.length - 1) {
        setIndex((current) => Math.min(current + 1, candidates.length - 1));
      }
    };

    layer.on("tileerror", onTileError);
    layer.addTo(map);
    return () => {
      layer.off("tileerror", onTileError);
      layer.remove();
    };
  }, [candidates.length, index, map, source]);

  return null;
}
