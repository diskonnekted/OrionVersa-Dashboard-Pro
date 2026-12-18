#!/usr/bin/env python3
"""Merge kerawanan bencana (KRB_03 Kawasan Rawan Bencana) dari folder exposedland
   (pola ruang SIMTARU per-desa) menjadi 3 layer GeoJSON untuk dashboard:
     - kerawanan_banjir.geojson     (KRB Banjir)
     - kerawanan_longsor.geojson    (KRB Gerakan Tanah / Longsor)
     - kerawanan_gunungapi.geojson  (KRB Letusan Gunung Api, KRB I/II/III)

   Poligon dengan kombinasi multi-bencana dimasukkan ke setiap layer terkait
   (props `kombinasi` memuat string KRB_03 lengkap).
"""
import json, re, sys, glob, os, math
from shapely.geometry import shape, mapping, Polygon, MultiPolygon

SRC_GLOB = "/media/diskonekted/NVME1/tmp/exposedland/geojson/per-desa/*/*/pola_ruang.geojson"
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "data")

SIMPLIFY_TOL = 0.00005   # ~5 m
MIN_PART_M2  = 200.0     # buang serpihan < 200 m2
ROUND_NDIG   = 5         # ~1.1 m presisi koordinat

CATS = [
    ("banjir",    "Banjir",         "kerawanan_banjir.geojson"),
    ("longsor",   "Gerakan Tanah (Longsor)", "kerawanan_longsor.geojson"),
    ("gunungapi", "Letusan Gunung Api",      "kerawanan_gunungapi.geojson"),
]

def parse_krb(s):
    """Return (flags: dict cat->bool, tingkat: str) dari string KRB_03."""
    flags = {
        "banjir":    "Banjir" in s,
        "longsor":   "Gerakan Tanah" in s or "Longsor" in s,
        "gunungapi": "Letusan" in s,
    }
    # Tingkat: KRB I/II/III (letusan) atau Tingkat Tinggi/Sedang/Rendah
    m = re.search(r"KRB\s*III", s, re.I)
    if m: ting = "KRB III"
    elif re.search(r"KRB\s*II(?!\w)", s, re.I): ting = "KRB II"
    elif re.search(r"KRB\s*I(?![I1])", s, re.I): ting = "KRB I"
    elif "Tingkat Tinggi" in s: ting = "Tingkat Tinggi"
    elif "Tingkat Sedang" in s: ting = "Tingkat Sedang"
    elif "Tingkat Rendah" in s: ting = "Tingkat Rendah"
    else: ting = ""
    return flags, ting

def force2d(c):
    if isinstance(c[0], (int, float)):
        return [round(float(c[0]), ROUND_NDIG), round(float(c[1]), ROUND_NDIG)]
    return [force2d(x) for x in c]

def _rebuild_valid(p, m2_per_deg2):
    """Rebuild poligon: buang ring degenerate (<3 titik) hasil simplify."""
    if len(p.exterior.coords) < 4 or p.area * m2_per_deg2 < MIN_PART_M2:
        return None
    holes = [h for h in p.interiors if len(h.coords) >= 4]
    try:
        np = Polygon(p.exterior, holes)
        if not np.is_valid:
            np = np.buffer(0)
        return np if not np.is_empty and np.geom_type == "Polygon" else None
    except Exception:
        return None

def clean_geom(geom):
    """Simplify + buang serpihan/ring degenerate + normalisasi 2D."""
    g = shape(geom)
    if g.geom_type not in ("Polygon", "MultiPolygon"):
        return None
    # faktor konversi derajat^2 -> m^2 pada lat Banjarnegara (~-7.35)
    m2_per_deg2 = 111320 * math.cos(math.radians(7.35)) * 110574
    if g.geom_type == "Polygon":
        if g.area * m2_per_deg2 < MIN_PART_M2:
            return None
        g = g.simplify(SIMPLIFY_TOL, preserve_topology=True)
        parts = [g]
    else:
        parts = [p for p in g.geoms if p.area * m2_per_deg2 >= MIN_PART_M2]
        if not parts:
            return None
        g = MultiPolygon(parts).simplify(SIMPLIFY_TOL, preserve_topology=True)
        parts = list(g.geoms) if g.geom_type == "MultiPolygon" else [g]
        parts = [p for p in parts if p.area * m2_per_deg2 >= MIN_PART_M2]
        if not parts:
            return None
    # Rebuild semua poligon dari ring yang valid
    polys = [v for v in (_rebuild_valid(p, m2_per_deg2) for p in parts) if v]
    if not polys:
        return None
    g = polys[0] if len(polys) == 1 else MultiPolygon(polys)
    out = mapping(g)  # tipe dari geometri asli — bukan dihitung ulang dari jumlah ring
    coords = force2d(out["coordinates"])
    return {"type": out["type"], "coordinates": coords}

def main():
    buckets = {cid: [] for cid, _, _ in CATS}
    n_files = n_scan = n_krb = n_skip = 0
    combo_count = 0

    for path in sorted(glob.glob(SRC_GLOB)):
        n_files += 1
        with open(path) as fh:
            d = json.load(fh)
        for f in d.get("features", []):
            n_scan += 1
            p = f.get("properties") or {}
            raw = (p.get("KRB_03") or "").strip()
            if not raw or raw.lower() == "tidak ada":
                n_skip += 1
                continue
            ng = clean_geom(f["geometry"])
            if not ng:
                n_skip += 1
                continue
            n_krb += 1
            flags, ting = parse_krb(raw)
            if sum(flags.values()) > 1:
                combo_count += 1
            base = {
                "NAMOBJ":   p.get("NAMOBJ") or "",
                "tingkat":  ting,
                "kecamatan": p.get("kecamatan") or (p.get("WADMKC") or "").replace("Kecamatan ", ""),
                "desa":     p.get("desa") or "",
                "kombinasi": raw if sum(flags.values()) > 1 else "",
                "KRB_03":   raw,
                "luas_ha":  p.get("luas_ha_geo"),
                "sumber":   "KRB RTRW Kab. Banjarnegara (SIMTARU, Permen ATR/BPN 1/2020)",
            }
            for cid, label, _ in CATS:
                if flags[cid]:
                    buckets[cid].append({
                        "type": "Feature",
                        "properties": {**base, "kategori": label},
                        "geometry": ng,
                    })

    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"Sumber   : {n_files} file pola_ruang, {n_scan} fitur discan")
    print(f"KRB      : {n_krb} poligon rawan dipakai ({n_skip} dilewati), {combo_count} kombinasi multi-bencana")
    print()
    for cid, label, fname in CATS:
        feats = buckets[cid]
        out = {"type": "FeatureCollection",
               "name": fname.replace(".geojson", ""),
               "features": feats}
        dest = os.path.join(OUT_DIR, fname)
        with open(dest, "w") as fh:
            json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
        kb = os.path.getsize(dest) / 1024
        tings = {}
        for x in feats:
            t = x["properties"]["tingkat"] or "?"
            tings[t] = tings.get(t, 0) + 1
        print(f"{fname:34s} {len(feats):5d} poligon  {kb:8.1f} KB  tingkat={tings}")

if __name__ == "__main__":
    main()
