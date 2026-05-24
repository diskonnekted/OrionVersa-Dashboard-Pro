# Konversi DEM untuk Analisis Lereng Terjal

## File yang Anda Miliki
- `*.tif` - File DEM utama (raster)
- `*.xml` - Metadata
- `*.ovr` - Overview/pyramid untuk rendering cepat

## Cara Konversi ke GeoJSON

### Metode 1: Menggunakan Python (Recommended)

#### 1. Install Dependencies
```bash
pip install numpy gdal
```

Atau install GDAL secara sistem:
- **Windows**: Download dari https://gdal.org/download.html
- **Atau pakai QGIS** (sudah include GDAL)

#### 2. Jalankan Script
```bash
python scripts/convert-dem.py dem_banjarnegara.tif public/data/dem-slope.geojson 0.001
```

Parameter:
- `dem_banjarnegara.tif` - File DEM Anda
- `public/data/dem-slope.geojson` - Output file
- `0.001` - Resolusi sampling (semakin kecil = semakin detail tapi semakin besar file)

---

### Metode 2: Menggunakan QGIS (GUI)

Jika tidak mau pakai command line:

1. **Buka QGIS**
2. **Load DEM**: Layer → Add Layer → Add Raster Layer → pilih file `.tif`
3. **Hitung Slope**:
   - Menu: Raster → Analysis → DEM (Terrain Models)
   - Input: file DEM Anda
   - Output: `slope.tif`
   - Mode: `slope`
4. **Konversi ke Points**:
   - Menu: Processing → Toolbox
   - Cari "Raster pixels to points"
   - Input: `slope.tif`
   - Output: simpan sebagai GeoJSON
5. **Simpan di** `public/data/dem-slope.geojson`

---

### Metode 3: Menggunakan GDAL Command Line

Jika sudah install GDAL:

```bash
# 1. Hitung slope
gdaldem slope dem_banjarnegara.tif slope.tif

# 2. Konversi ke XYZ
gdal_translate -of XYZ slope.tif slope.txt

# 3. Konversi XYZ ke GeoJSON (pakai script Python atau manual)
```

---

## Format Output GeoJSON

File `dem-slope.geojson` akan berisi:

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {
        "slope": 45.2,
        "risk_level": "SANGAT_TINGGI",
        "risk_color": "#7f1d1d",
        "elevation": 1234.5
      },
      "geometry": {
        "type": "Point",
        "coordinates": [109.68, -7.36]
      }
    }
  ]
}
```

---

## Level Risiko Lereng

| Sudut | Level | Warna | Keterangan |
|-------|-------|-------|------------|
| > 40° | SANGAT_TINGGI | Merah Gelap | Sangat berbahaya |
| 30-40° | TINGGI | Merah | Berbahaya |
| 20-30° | SEDANG | Kuning | Waspada |
| < 20° | RENDAH | Hijau | Aman |

---

## Setelah Dapat File GeoJSON

1. Taruh file di `public/data/dem-slope.geojson`
2. Tambahkan ke daftar fetch di `DashboardAnalysis.tsx`:
   ```typescript
   const files = [
     // ... files lainnya
     "dem-slope.geojson"
   ];
   ```
3. Update kode `slope_vulnerability` untuk membaca data:
   ```typescript
   else if (toolId === "slope_vulnerability") {
     const demData = data["dem-slope.geojson"];
     if (!demData) { 
       alert("Data DEM belum tersedia."); 
       setLoading(false); 
       return; 
     }
     // Process demData...
   }
   ```

---

## Troubleshooting

### Error: "Cannot open file"
- Pastikan path file benar
- Cek apakah file `.tif` corrupt

### Error: "Cannot read geotransform"
- File TIF tidak memiliki informasi geospatial
- Pastikan file adalah GeoTIFF, bukan TIF biasa

### File output terlalu besar
- Naikkan nilai resolution (misal dari 0.001 ke 0.002)
- Semakin kecil resolution = semakin sedikit points

### GDAL tidak bisa install
- Pakai QGIS yang sudah include GDAL
- Atau pakai metode QGIS GUI
