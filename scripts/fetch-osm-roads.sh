#!/usr/bin/env bash
# Tarik semua highway OSM dalam batas kab. Banjarnegara via Overpass API
# Output: /tmp/osm_roads_full.json (overpass raw)
set -u
POLY="$(cat /tmp/bn_poly.txt)"
Q='[out:json][timeout:600];way["highway"](poly:"'"$POLY"'");out geom;'
MIRRORS=(
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
  "https://overpass.private.coffee/api/interpreter"
  "https://overpass-api.de/api/interpreter"
  "https://overpass.kumi.systems/api/interpreter"
)
for i in 1 2 3; do
  for ep in "${MIRRORS[@]}"; do
    echo "[$(date +%T)] attempt $i -> $ep"
    code=$(curl -s --max-time 600 -o /tmp/osm_roads_full.json -w "%{http_code}" \
      -H "User-Agent: OrionVersaDashboard/1.0 (gis-local)" \
      --data-urlencode "data=$Q" "$ep")
    size=$(wc -c < /tmp/osm_roads_full.json)
    nways=$(grep -o '"type": *"way"' /tmp/osm_roads_full.json 2>/dev/null | wc -l)
    echo "  http=$code size=$size ways=$nways"
    if [ "$code" = "200" ] && [ "$nways" -gt 1000 ]; then
      echo "SUKSES: $ep"
      exit 0
    fi
    sleep 5
  done
  sleep 20
done
echo "GAGAL: semua mirror"
exit 1
