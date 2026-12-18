#!/usr/bin/env python3
"""Potong semua layer jalan ke dalam batas resmi Kab. Banjarnegara.

- Boundary  : union 278 desa resmi (public/data/peta_desa.geojson)
- Metode    : shapely intersection (fitur utuh di dalam -> langsung lolos;
              fitur yang keluar -> dipotong, hasil MultiLineString 1 fitur,
              TIDAK dipecah jadi banyak fitur kecil seperti turf.lineSplit)
- Serpihan  : bagian hasil potongan < MIN_PART_M dianggap artefak, dibuang
- Buffer    : BOUNDARY_BUFFER_DEG untuk toleransi presisi batas (≈ 25 m)
"""
import json, sys, math
from shapely.geometry import shape, LineString, MultiLineString, mapping
from shapely.ops import unary_union
from shapely.prepared import prep

DATA = 'public/data'
TARGETS = sys.argv[1:] or [
    f'{DATA}/jalan.geojson',
    f'{DATA}/simtaru/jalan_ruas.geojson',
    f'{DATA}/jalan_kabupaten.geojson',
    f'{DATA}/jalan_provinsi.geojson',
    f'{DATA}/jalan_nasional.geojson',
]
BOUNDARY_FILE = f'{DATA}/peta_desa.geojson'
BOUNDARY_BUFFER_DEG = 0.00025   # ~25 m
MIN_PART_M = 25.0               # buang serpihan < 25 m

def part_len_m(coords):
    total = 0.0
    for (x1, y1), (x2, y2) in zip(coords, coords[1:]):
        mx = math.cos(math.radians((y1 + y2) / 2))
        total += math.hypot((x2 - x1) * 111320 * mx, (y2 - y1) * 110574)
    return total

def force2d(c):
    """Rekursif buang komponen Z dan normalisasi ke pasangan [lon, lat].

    Menangani koordinat campuran 2D/3D dalam satu LineString (warisan KML):
    [[109.5, -7.3, 0], [109.6, -7.2], ...] -> [[109.5, -7.3], [109.6, -7.2]]
    """
    if isinstance(c[0], (int, float)):
        return [float(c[0]), float(c[1])]
    return [force2d(x) for x in c]

def to_shape(g):
    """shape() toleran koordinat 3D / campuran 2D-3D (warisan konversi KML)."""
    t = g['type']; c = g['coordinates']
    if t in ('LineString', 'MultiLineString') and isinstance(c, list) and c:
        c = force2d(c)
    return shape({'type': t, 'coordinates': c})

print('Muat boundary (union 278 desa)...')
bd = json.load(open(BOUNDARY_FILE))
union = unary_union([shape(f['geometry']) for f in bd['features'] if f.get('geometry')])
union = union.buffer(BOUNDARY_BUFFER_DEG)
prep_union = prep(union)
bnd = union.bounds
print('  bbox batas: lon %.4f..%.4f, lat %.4f..%.4f' % (bnd[0], bnd[2], bnd[1], bnd[3]))

for path in TARGETS:
    try:
        d = json.load(open(path))
    except FileNotFoundError:
        print(f'-- {path}: tidak ada, lewati')
        continue
    feats = d['features']
    out_feats, dropped, clipped_cnt, kept_intact = [], 0, 0, 0
    km_before = km_after = 0.0

    for ft in feats:
        g = ft.get('geometry')
        if not g:
            continue
        try:
            line = to_shape(g)
        except Exception as e:
            print(f'   [warn] fitur dilewati (geom rusak): {e}')
            continue
        if line.geom_type not in ('LineString', 'MultiLineString'):
            out_feats.append(ft); continue
        km_before += line.length * 111.32

        # cepat: sudah di dalam?
        if prep_union.contains(line):
            kept_intact += 1
            km_after += line.length * 111.32
            out_feats.append(ft)
            continue

        res = line.intersection(union)
        parts = []
        if res.geom_type == 'LineString':
            parts = [res]
        elif res.geom_type == 'MultiLineString':
            parts = list(res.geoms)
        elif res.geom_type == 'GeometryCollection':
            parts = [p for p in res.geoms if p.geom_type in ('LineString', 'MultiLineString')]
        coords_parts = []
        for p in parts:
            segs = [p.coords] if p.geom_type == 'LineString' else [g2.coords for g2 in p.geoms]
            for co in segs:
                co = list(co)
                if len(co) >= 2 and part_len_m(co) >= MIN_PART_M:
                    coords_parts.append([[round(x, 6), round(y, 6)] for x, y in co])
        if not coords_parts:
            dropped += 1
            continue
        km_after += sum(part_len_m(c) for c in coords_parts) / 1000.0
        clipped_cnt += 1
        geom_out = ({'type': 'LineString', 'coordinates': coords_parts[0]}
                    if len(coords_parts) == 1 else
                    {'type': 'MultiLineString', 'coordinates': coords_parts})
        out_feats.append({'type': 'Feature', 'properties': ft.get('properties'), 'geometry': geom_out})

    print(f'-- {path}')
    print(f'   fitur: {len(feats)} -> {len(out_feats)} (utuh: {kept_intact}, dipotong: {clipped_cnt}, dibuang: {dropped})')
    print(f'   panjang: {km_before:.1f} km -> {km_after:.1f} km (buang {km_before-km_after:.1f} km)')
    with open(path, 'w') as f:
        json.dump({'type': 'FeatureCollection', 'name': d.get('name', ''), 'features': out_feats},
                  f, ensure_ascii=False, separators=(',', ':'))
print('Selesai.')
