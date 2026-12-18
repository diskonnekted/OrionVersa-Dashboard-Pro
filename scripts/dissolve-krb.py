#!/usr/bin/env python3
"""Dissolve batas internal layer KRB tanpa mencampur tingkat kerawanan."""
import json
import os
from collections import defaultdict
from pathlib import Path

from shapely.geometry import mapping, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data"


def load_valid(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    result = []
    for feature in data.get("features", []):
        geom_json = feature.get("geometry")
        if not geom_json:
            continue
        geom = shape(geom_json)
        if not geom.is_valid:
            geom = geom.buffer(0)
        if not geom.is_empty:
            result.append((feature.get("properties") or {}, geom))
    return data, result


def save_groups(path, data, records, group_key, keep_props):
    groups = defaultdict(list)
    for props, geom in records:
        groups[group_key(props)].append((props, geom))

    output_features = []
    for key, items in sorted(groups.items(), key=lambda item: str(item[0])):
        merged = unary_union([geom for _, geom in items])
        if not merged.is_valid:
            merged = merged.buffer(0)
        if merged.is_empty:
            continue
        props = keep_props(key, [p for p, _ in items])
        output_features.append({
            "type": "Feature",
            "properties": props,
            "geometry": mapping(merged),
        })

    output = {"type": "FeatureCollection", "name": data.get("name", path.stem), "features": output_features}
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    os.replace(temp, path)
    parts = sum(len(f["geometry"].get("coordinates", [])) for f in output_features)
    print(f"{path.relative_to(ROOT)}: {len(records)} fitur -> {len(output_features)} grup, {parts} bagian MultiPolygon")


def dissolve_esmap():
    path = DATA / "krb_esmap.geojson"
    data, records = load_valid(path)
    def props_for(_key, props):
        first = props[0]
        merged = dict(first)
        merged["fitur_asal"] = len(props)
        for field in ("desa", "kecamatan"):
            values = sorted({str(p[field]).strip() for p in props if p.get(field)})
            if values:
                merged[field] = ", ".join(values)
        return merged
    save_groups(path, data, records, lambda _p: "semua", props_for)


def dissolve_rtrw(name):
    path = DATA / f"{name}.geojson"
    if not path.exists():
        return
    data, records = load_valid(path)
    def props_for(level, props):
        result = dict(props[0])
        result["tingkat"] = level
        result["fitur_asal"] = len(props)
        result["desa_list"] = ", ".join(sorted({str(p["desa"]).strip() for p in props if p.get("desa")}))
        result["kecamatan_list"] = ", ".join(sorted({str(p["kecamatan"]).strip() for p in props if p.get("kecamatan")}))
        raw = sorted({str(p["KRB_03"]).strip() for p in props if p.get("KRB_03")})
        result["kombinasi"] = " | ".join(raw) if len(raw) > 1 else (raw[0] if raw else "")
        return result
    save_groups(path, data, records, lambda p: p.get("tingkat") or "Tidak diketahui", props_for)


def main():
    dissolve_esmap()
    for name in ("kerawanan_banjir", "kerawanan_longsor", "kerawanan_gunungapi"):
        dissolve_rtrw(name)


if __name__ == "__main__":
    main()
