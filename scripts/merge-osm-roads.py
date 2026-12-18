#!/usr/bin/env python3
"""Merge Overpass OSM roads ke public/data/jalan.geojson (skema Geofabrik).
- Konversi way Overpass -> fitur skema lama (osm_id, name, ref, type, oneway, bridge, maxspeed)
- Dedupe terhadap osm_id existing
- Filter: buang highway yang tidak relevan layer (proposed, construction, disused, raceway)
"""
import json, sys
from collections import Counter

SRC_OVERPASS = '/tmp/osm_roads_full.json'
DST = 'public/data/jalan.geojson'

SKIP_HIGHWAY = {'proposed', 'construction', 'disused', 'raceway', 'bus_guideway', 'corridor', 'elevator', 'platform'}

with open(SRC_OVERPASS) as f:
    op = json.load(f)

existing = json.load(open(DST))
old_ids = set()
for ft in existing['features']:
    oid = (ft.get('properties') or {}).get('osm_id')
    # skema Geofabrik: osm_id berupa digit string/negative untuk rel; way -> id apa adanya
    if oid is not None:
        old_ids.add(str(oid).lstrip('w'))
print('existing fitur:', len(existing['features']), '| osm_id unik:', len(old_ids))

new_feats = []
skipped_hw = Counter()
for el in op.get('elements', []):
    if el.get('type') != 'way':
        continue
    tags = el.get('tags') or {}
    hw = tags.get('highway')
    if not hw or hw in SKIP_HIGHWAY:
        skipped_hw[hw or 'none'] += 1
        continue
    geom = el.get('geometry') or []
    if len(geom) < 2:
        continue
    coords = [[g['lon'], g['lat']] for g in geom]
    props = {
        'osm_id': str(el['id']),
        'name': tags.get('name'),
        'ref': tags.get('ref'),
        'type': hw,
        'oneway': tags.get('oneway'),
        'bridge': tags.get('bridge'),
        'maxspeed': tags.get('maxspeed'),
    }
    new_feats.append({'type': 'Feature', 'properties': props, 'geometry': {'type': 'LineString', 'coordinates': coords}})

print('kandidat baru:', len(new_feats))
added = [ft for ft in new_feats if str(ft['properties']['osm_id']) not in old_ids]
dup = len(new_feats) - len(added)
print('duplikat dilewati:', dup, '| benar-benar baru:', len(added))
print('highway terlewat:', dict(skipped_hw.most_common(10)))

merged = existing['features'] + added
out = {'type': 'FeatureCollection', 'name': 'roads', 'features': merged}
with open(DST, 'w') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
print('total fitur setelah merge:', len(merged))
print('tersimpan ->', DST)
