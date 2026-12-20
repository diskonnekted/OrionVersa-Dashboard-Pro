#!/usr/bin/env python3
"""Clip the local building polygons to the Banjarnegara village boundary union."""
import json
import os
from pathlib import Path

from shapely.geometry import GeometryCollection, MultiPolygon, Polygon, mapping, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "public" / "data"
SOURCE = DATA_DIR / "buildings_banjarnegara.geojson"
BOUNDARY = DATA_DIR / "peta_desa.geojson"
OUTPUT = DATA_DIR / "buildings-banjarnegara-clipped.geojson"


def polygon_parts(geometry):
    if geometry.geom_type in ("Polygon", "MultiPolygon"):
        yield geometry
    elif isinstance(geometry, GeometryCollection) or hasattr(geometry, "geoms"):
        for part in geometry.geoms:
            yield from polygon_parts(part)


def load_boundary(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    polygons = []
    for feature in data.get("features", []):
        geometry_data = feature.get("geometry")
        if not geometry_data:
            continue
        geometry = shape(geometry_data)
        if not geometry.is_valid:
            geometry = geometry.buffer(0)
        polygons.extend(part for part in polygon_parts(geometry) if not part.is_empty)
    if not polygons:
        raise ValueError(f"No polygon boundary found in {path}")
    return unary_union(polygons)


def main():
    boundary = load_boundary(BOUNDARY)
    source = json.loads(SOURCE.read_text(encoding="utf-8"))
    output_features = []
    outside_count = 0
    clipped_count = 0

    for feature in source.get("features", []):
        geometry_data = feature.get("geometry")
        if not geometry_data:
            outside_count += 1
            continue
        geometry = shape(geometry_data)
        if not geometry.is_valid:
            geometry = geometry.buffer(0)
        clipped = geometry.intersection(boundary)
        if clipped.is_empty:
            outside_count += 1
            continue
        parts = [part for part in polygon_parts(clipped) if not part.is_empty and part.area > 0]
        if not parts:
            outside_count += 1
            continue
        result = unary_union(parts)
        if not result.equals(geometry):
            clipped_count += 1
        output_features.append({
            "type": "Feature",
            "properties": feature.get("properties") or {},
            "geometry": mapping(result),
        })

    collection = {
        "type": "FeatureCollection",
        "name": "buildings-banjarnegara-clipped",
        "features": output_features,
    }
    temporary = OUTPUT.with_suffix(".geojson.tmp")
    with temporary.open("w", encoding="utf-8") as stream:
        json.dump(collection, stream, ensure_ascii=False, separators=(",", ":"))
    os.replace(temporary, OUTPUT)
    print(f"Features written: {len(output_features)}")
    print(f"Features outside boundary: {outside_count}")
    print(f"Features clipped: {clipped_count}")
    print(f"Output: {OUTPUT}")


if __name__ == "__main__":
    main()
