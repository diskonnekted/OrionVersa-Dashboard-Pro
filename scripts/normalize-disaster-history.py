#!/usr/bin/env python3
"""Normalize historical disaster points into a small, public-safe schema."""

from __future__ import annotations

import html
import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from shapely.geometry import shape
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_DATA = ROOT / "public" / "data"
SOURCE_DATA = ROOT / "data" / "private"
YEARS = range(2021, 2026)

TYPE_PATTERNS = (
    (re.compile(r"\b(?:tanah\s+)?longs(?:or|ar)|tanah\s+iongsor|tanah\s+bergerak|gerakan\s+tanah|pergerakan\s+tanah|talud\s+longs", re.I), "Tanah Longsor"),
    (re.compile(r"\bbanjir\b|luapan\s+sungai|rob\b", re.I), "Banjir"),
    (re.compile(r"\bkebakaran\b|terbakar|rumah\s+terbakar", re.I), "Kebakaran"),
    (re.compile(r"angin\s+kencang|puting\s+beliung|angin\s+ribut", re.I), "Angin Kencang"),
    (re.compile(r"\bgempa(?:\s+bumi)?\b", re.I), "Gempa Bumi"),
    (re.compile(r"\bkekeringan\b", re.I), "Kekeringan"),
    (re.compile(r"pohon\s+tumbang", re.I), "Pohon Tumbang"),
    (re.compile(r"rumah\s+roboh|bangunan\s+roboh|ambruk", re.I), "Rumah Roboh"),
    (re.compile(r"laka\s+(?:air|lantas)|kecelakaan\s+(?:air|lalu\s+lintas)", re.I), "Kecelakaan"),
    (re.compile(r"orang\s+hilang|korban\s+hilang", re.I), "Orang Hilang"),
    (re.compile(r"(?:letusan|erupsi|gunung\s+api)", re.I), "Letusan Gunung Api"),
    (re.compile(r"\bpetir\b|sambaran\s+petir", re.I), "Petir"),
)

TYPE_KEYS = (
    "JENIS KEJADIAN",
    "JENIS_KEJADIAN",
    "Jenis Kejadian",
    "jenis kejadian",
    "Kejadian",
    "kejadian",
)
DATE_KEYS = (
    "Tanggal",
    "Tgl",
    "WAKTU_KEJADIAN",
    "WAKTU KEJADIAN",
    "WAKTU KEJADIAN ",
)
LOCATION_KEYS = (
    "LOKASI_KEJADIAN_Desa__Kecamatan",
    "LOKASI KEJADIAN (Desa, Kecamatan)",
    "LOKASI KEJADIAN (Desa, Kecamatan) ",
)


def clean(value: Any) -> str:
    if value is None:
        return ""
    text = html.unescape(str(value)).replace("\xa0", " ")
    text = re.sub(r"<[^>]+>", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def description(props: dict[str, Any]) -> str:
    return clean(props.get("description", ""))


def labeled_text(text: str, labels: tuple[str, ...]) -> str:
    if not text:
        return ""
    escaped = "|".join(re.escape(label) for label in labels)
    match = re.search(rf"(?:{escaped})\s*:\s*(.*?)(?=\s+[A-Z][A-Z /_()]+\s*:|$)", text, re.I)
    return clean(match.group(1)) if match else ""


def first_value(props: dict[str, Any], keys: tuple[str, ...]) -> str:
    for key in keys:
        value = clean(props.get(key))
        if value:
            return value
    return ""


def classify_type(text: str) -> str | None:
    for pattern, label in TYPE_PATTERNS:
        if pattern.search(text):
            return label
    return None


def event_type(props: dict[str, Any]) -> tuple[str, str | None]:
    explicit = first_value(props, TYPE_KEYS)
    if not explicit:
        explicit = labeled_text(description(props), TYPE_KEYS)

    # Structured type fields are authoritative when they contain a known category.
    if explicit:
        classified = classify_type(explicit)
        if classified:
            return classified, classified

    # Some older reports have no type field; use controlled keyword detection in
    # the report text, never the raw report/name as a category value.
    report_text = " ".join(
        clean(value)
        for key, value in props.items()
        if key not in {"gx_media_links"} and value is not None
    )
    classified = classify_type(report_text)
    if classified:
        return classified, None
    return "Tidak Terklasifikasi", None


def parse_date(value: str, year: int) -> str | None:
    if not value:
        return None
    for fmt in ("%d %B %Y", "%d %b %Y", "%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(value, fmt).date().isoformat()
        except ValueError:
            pass
    match = re.search(r"(\d{1,2})[ /-]+(\d{1,2})[ /-]+(20\d{2})", value)
    if match:
        try:
            return datetime.strptime("/".join(match.groups()), "%d/%m/%Y").date().isoformat()
        except ValueError:
            pass
    return str(year)


def main() -> None:
    villages = json.loads((PUBLIC_DATA / "peta_desa.geojson").read_text())
    village_shapes = [shape(feature["geometry"]) for feature in villages["features"]]
    village_union = prep(village_shapes[0]) if len(village_shapes) == 1 else prep(unary_union(village_shapes))
    manifest: dict[str, Any] = {"schema_version": 1, "years": {}}

    for year in YEARS:
        source_path = SOURCE_DATA / f"bencana-banjarnegara-{year}.geojson"
        source = json.loads(source_path.read_text())
        output_features = []
        missing_type = 0
        non_point = 0
        outside_boundary = 0

        for index, feature in enumerate(source.get("features", []), start=1):
            geometry = feature.get("geometry")
            if not geometry or geometry.get("type") != "Point":
                non_point += 1
                continue
            point = shape(geometry)
            if not village_union.intersects(point):
                outside_boundary += 1
                continue
            props = feature.get("properties") or {}
            normalized_type, raw_type = event_type(props)
            if normalized_type == "Tidak Terklasifikasi":
                missing_type += 1
            date_value = first_value(props, DATE_KEYS)
            if not date_value:
                date_value = labeled_text(description(props), DATE_KEYS)
            location = first_value(props, LOCATION_KEYS)
            output_features.append(
                {
                    "type": "Feature",
                    "id": f"{year}-{index:04d}",
                    "geometry": geometry,
                    "properties": {
                        "event_id": f"{year}-{index:04d}",
                        "year": year,
                        "event_type": normalized_type,
                        "event_type_raw": raw_type or None,
                        "event_date": parse_date(date_value, year),
                        "location": location or None,
                    },
                }
            )

        output = {
            "type": "FeatureCollection",
            "name": f"Bencana Banjarnegara {year} - normalized",
            "features": output_features,
        }
        target = PUBLIC_DATA / f"bencana-banjarnegara-{year}.normalized.geojson"
        target.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")))
        manifest["years"][str(year)] = {
            "source": source_path.name,
            "output": target.name,
            "source_features": len(source.get("features", [])),
            "normalized_features": len(output_features),
            "non_point_skipped": non_point,
            "outside_banjarnegara_boundary": outside_boundary,
            "unclassified_type": missing_type,
        }

    (PUBLIC_DATA / "bencana-history-manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(manifest, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
