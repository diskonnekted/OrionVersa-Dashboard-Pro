#!/usr/bin/env python3
"""Dissolve batas internal per kelas NAMOBJ dalam layer Pola Ruang RTRW."""
import json
import os
from pathlib import Path
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "public" / "data" / "pola_ruang"


def main():
    files = sorted(DATA_DIR.glob("*.geojson"))
    if not files:
        raise SystemExit(f"Tidak ada file GeoJSON di {DATA_DIR}")

    for path in files:
        with path.open(encoding="utf-8") as stream:
            collection = json.load(stream)
        features = collection.get("features", [])
        valid = []
        names = set()
        for feature in features:
            geometry = feature.get("geometry")
            if not geometry:
                continue
            geom = shape(geometry)
            if geom.is_empty:
                continue
            if not geom.is_valid:
                geom = geom.buffer(0)
            if geom.is_empty:
                continue
            valid.append(geom)
            name = (feature.get("properties") or {}).get("NAMOBJ")
            if name:
                names.add(name)

        if not valid:
            print(f"{path.name}: kosong, dilewati")
            continue

        dissolved = unary_union(valid)
        if not dissolved.is_valid:
            dissolved = dissolved.buffer(0)
        name = next(iter(names)) if len(names) == 1 else path.stem.replace("_", " ").title()
        output = {
            "type": "FeatureCollection",
            "name": path.stem,
            "features": [{
                "type": "Feature",
                "properties": {
                    "NAMOBJ": name,
                    "fitur_asal": len(features),
                    "keterangan": "Geometri dissolve per kelas NAMOBJ; komponen terpisah dipertahankan.",
                },
                "geometry": mapping(dissolved),
            }],
        }
        temporary = path.with_suffix(".geojson.tmp")
        with temporary.open("w", encoding="utf-8") as stream:
            json.dump(output, stream, ensure_ascii=False, separators=(",", ":"))
        os.replace(temporary, path)
        components = len(dissolved.geoms) if hasattr(dissolved, "geoms") else 1
        print(f"{path.name}: {len(features)} fitur -> 1 geometri, {components} bagian")


if __name__ == "__main__":
    main()
