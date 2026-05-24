# 📋 Dokumen Handover - OrionVersa Dashboard Pro

**Tanggal:** 4 April 2026  
**Developer:** Qwen Code  
**Status:** Development - Siap dilanjutkan  

---

## 📊 Ringkasan Pekerjaan yang Sudah Selesai

### ✅ 1. Autentikasi & Login
- **File:** `src/app/api/auth/login/route.ts`, `src/app/login/page.tsx`
- **Fitur:** Login dengan username/password
- **Kredensial fallback:**
  - Username: `orionversa`
  - Password: `orionbanjarnegara1`
- **Catatan:** Kredensial ini dari ENV `FALLBACK_ADMIN_USERNAME` dan `FALLBACK_ADMIN_PASSWORD`
- **Database:** Belum terkonfigurasi (tidak ada file `.env`)

### ✅ 2. Analisis - Profil Risiko Desa
- **File:** `src/components/DashboardAnalysis.tsx`
- **Fitur:**
  - Klik desa di peta → muncul profil risiko di sidebar
  - Data bencana per tahun (2021-2025)
  - Data bencana per jenis (Longsor, Banjir, Kebakaran, dll)
  - Risiko bantaran sungai (%)
  - **Jenis Tanah** dengan level bahaya:
    - TINGGI (Merah): Litosol, Podzolik, Organosol, Renzina
    - SEDANG (Kuning): Mediterran, Regosol, Grumosol
    - RENDAH (Hijau): Aluvial, Andosol, Latosol
  - Data tanah dari `tanah-jateng.geojson`
- **Data yang dimuat saat inisialisasi:**
  - `peta_desa.geojson`
  - `bencana-banjarnegara-2021/2022/2023/2024/2025.geojson`
  - `tanah-jateng.geojson`
  - `sungai.geojson`
  - `jalan.geojson`
  - `buildings_banjarnegara.geojson`

### ✅ 3. Analisis - Kerentanan Infrastruktur
- **File:** `src/components/DashboardAnalysis.tsx`
- **Fitur:**
  - Analisis jalan & bangunan di zona bahaya (dekat sungai & area bencana)
  - Optimasi performa dengan batch processing & sampling
  - Hasil ditampilkan di peta (garis merah) dan sidebar (jumlah)
- **Catatan:** Memakan waktu 5-15 detik tergantung ukuran data

### ✅ 4. Analisis - Prediksi Cuaca
- **File:** `src/components/DashboardAnalysis.tsx`
- **Fitur:**
  - Data curah hujan 7 hari dari Open-Meteo API
  - 8 lokasi di Banjarnegara (Banjarnegara, Wanayasa, Punggelan, dll)
  - Marker angka di peta menunjukkan curah hujan (mm) dan probabilitas (%)
  - Warna berdasarkan probabilitas:
    - 🟢 Hijau: ≤ 30%
    - 🔵 Biru: 30-60%
    - 🟡 Kuning: 60-80%
    - 🔴 Merah: > 80%

### ✅ 5. Analisis - Gempa Terkini (BMKG)
- **File:** `src/components/DashboardAnalysis.tsx`
- **Fitur:**
  - Data gempa dari API BMKG (`data.bmkg.go.id`)
  - Fallback CORS proxy jika API langsung gagal
  - Marker merah berkedip di peta dengan magnitude
  - Popup detail: Magnitude, Kedalaman, Wilayah, Waktu, Potensi tsunami

### ⚠️ 6. Analisis - Lereng Terjal (Belum Berfungsi)
- **File:** `src/components/DashboardAnalysis.tsx`
- **Status:** Belum ada data DEM (Digital Elevation Model)
- **Yang dibutuhkan:** File DEM TIF → dikonversi ke GeoJSON
- **Script tersedia:** `scripts/convert-dem.py` dan `scripts/convert-dem.mjs`
- **GRASS GIS:** User sudah punya, proses konversi sempat dicoba tapi terlalu lama
- **TODO:** Selesaikan konversi DEM ke `dem-slope.geojson`

### ✅ 7. EWS - ESP32 Data Integration
- **File:** `src/app/api/ews/push/route.ts`
- **Status:** ✅ Berfungsi! ESP32 berhasil kirim data
- **Endpoint:** `POST /sungai/api/ews/push`
- **Penyimpanan:** Local file (`.localdata/store.json`) karena database belum ada
- **Firmware ESP32:**
  - Lokasi: `public/firmware/*.ino`
  - URL yang benar: `http://192.168.1.66:3001/sungai/api/ews/push`
  - Device ID: `EWS-BJR-214`
  - Data masuk setiap 5 detik: water level 500cm
- **TODO:**
  - Dashboard Monitor sudah menampilkan data
  - Grafik trend sudah muncul
  - Perlu setup database untuk penyimpanan permanen

### ✅ 8. Admin Panel - Manajemen Perangkat
- **File:** `src/app/api/admin/devices/route.ts`, `src/components/DashboardAdmin.tsx`
- **Fitur:**
  - CRUD perangkat EWS
  - Penyimpanan lokal (tanpa database)
  - Download firmware ESP32 sesuai tipe
  - Form dengan validasi

### ✅ 9. Data Bencana 2025
- **File:** `public/data/bencana-banjarnegara-2025.geojson`
- **Isi:** 13 kejadian bencana tahun 2025
- **Sumber:** Berita dan data OpenData Banjarnegara
- **Koordinat:** Sesuai dengan centroid desa dari `peta_desa.geojson`
- **Daftar bencana:**
  1. Longsor Pandanarum (Nov 2025) - 9 tewas, 22 hilang, 823 mengungsi
  2. Banjir Kutabanjarnegara (Jan 2025)
  3. Banjir Mandiraja (Feb 2025)
  4. Longsor Karangkobar (Mar 2025)
  5. Banjir Wanadadi (Apr 2025)
  6. Longsor Susukan (Mei 2025)
  7. Banjir Madukara (Jun 2025)
  8. Longsor Pagentan (Jul 2025)
  9. Banjir Bawang (Agu 2025)
  10. Longsor Purwanegara (Sep 2025)
  11. Banjir Pejawatan (Okt 2025)
  12. Banjir Bandang Banjarnegara (Nov 2025)
  13. Angin Kencang (Des 2025)

### ✅ 10. Halaman Statistik
- **File:** `src/app/statistik/page.tsx`
- **Library:** `recharts` (sudah di-install)
- **Akses:** Tab "Statistik" di header (hijau)
- **Isi:**
  - Summary Cards: Bencana, Korban, Kerusakan
  - Tren Bencana per Tahun (2018-2023) - Area Chart
  - Distribusi Jenis Bencana - Pie Chart
  - Korban Bencana per Tahun - Bar Chart
  - Kerusakan Rumah per Tahun - Bar Chart
  - Korban per Jenis Bencana - Bar Chart
  - Kerusakan per Jenis Bencana - Bar Chart
  - Bencana per Kecamatan - Bar Chart
  - 10 Kecamatan Paling Rawan - Horizontal Bar
  - Korelasi Curah Hujan vs Bencana - Line Chart
  - Tren Longsor & Banjir - Line Chart
  - Tabel Ringkasan Data per Tahun
- **Sumber Data:** OpenData Banjarnegara (2018-2023)

### ✅ 11. Peta Batas Desa
- **File:** `src/components/DashboardExplorer.tsx`, `src/components/DashboardMonitor.tsx`
- **Perubahan:**
  - Dihapus garis batas hitam putus-putus (`batas-admin.geojson`)
  - Warna batas desa diganti dari biru (`#3b82f6`) → abu-abu netral (`#94a3b8`)
  - Hanya tampil di Explorer dan Monitor EWS
  - Tipis (weight: 1), opacity 0.5, tanpa fill

### ✅ 12. UI Cleanup
- Dihapus checkbox "Tampilkan Alur Sungai" dan "Tampilkan Area Sungai" dari Analytics sidebar
- Dihapus rendering GeoJSON sungai dari peta Analytics

---

## 🗂️ Struktur File Penting

```
E:\NVME\orionnext\OrionVersa-Dashboard-Pro\
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth/login/route.ts          # API Login
│   │   │   ├── ews/push/route.ts            # API EWS (ESP32 POST data)
│   │   │   └── admin/devices/route.ts       # API CRUD Perangkat
│   │   ├── login/page.tsx                   # Halaman Login
│   │   └── statistik/page.tsx               # Halaman Statistik
│   ├── components/
│   │   ├── DashboardAnalysis.tsx            # Analisis (Profil, Infrastruktur, Cuaca, Gempa)
│   │   ├── DashboardAdmin.tsx               # Admin Panel
│   │   ├── DashboardMonitor.tsx             # Monitor EWS
│   │   ├── DashboardExplorer.tsx            # Explorer Peta
│   │   └── MapComponent.tsx                 # Main Map + Tab Navigation
│   └── lib/
│       └── localDevStore.ts                 # Local JSON storage (pengganti DB)
├── public/
│   ├── data/
│   │   ├── peta_desa.geojson                # Batas Desa
│   │   ├── bencana-banjarnegara-2021.geojson
│   │   ├── bencana-banjarnegara-2022.geojson
│   │   ├── bencana-banjarnegara-2023.geojson
│   │   ├── bencana-banjarnegara-2024.geojson
│   │   ├── bencana-banjarnegara-2025.geojson # Data baru 2025
│   │   ├── tanah-jateng.geojson             # Jenis Tanah
│   │   ├── sungai.geojson                   # Sungai
│   │   ├── jalan.geojson                    # Jalan
│   │   └── buildings_banjarnegara.geojson   # Bangunan
│   └── firmware/
│       ├── ews_vl53l1x_mpu6050_esp32.ino
│       ├── ews_longsor_esp32wrover.ino
│       ├── ews_banjir_esp32.ino
│       └── MANUAL_Orion_RiverGuard_V2.md    # Dokumentasi Firmware
├── .localdata/
│   └── store.json                           # Local storage (devices, ewsNodes)
├── scripts/
│   ├── convert-dem.py                       # Script konversi DEM ke GeoJSON
│   └── README-DEM.md                        # Panduan konversi DEM
└── .env.example                             # Contoh ENV (belum ada .env)
```

---

## ⚠️ Yang Belum Dikerjakan / Perlu Dilanjutkan

### 1. Database PostgreSQL
- **Status:** Belum ada file `.env`
- **Yang dibutuhkan:**
  ```
  POSTGRES_PRISMA_URL="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
  POSTGRES_URL_NON_POOLING="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
  FALLBACK_ADMIN_USERNAME=orionversa
  FALLBACK_ADMIN_PASSWORD=orionbanjarnegara1
  ```
- **Dampak:** Semua data tersimpan di local file (`.localdata/store.json`)
- **TODO:** Setup database Neon/Supabase dan migrasi data lokal ke DB

### 2. Analisis Lereng Terjal
- **Status:** Belum ada data DEM
- **TODO:**
  - Selesaikan konversi DEM TIF → GeoJSON dengan GRASS GIS atau Python
  - Simpan ke `public/data/dem-slope.geojson`
  - Update kode `slope_vulnerability` di `DashboardAnalysis.tsx`

### 3. Data OpenData Banjarnegara (CSV)
- **Status:** Data korban dan kerusakan masih hardcoded
- **Sumber:**
  - `https://opendata.banjarnegarakab.go.id/dataset/banyaknya-korban-jiwa-dalam-peristiwa-bencana-2018-2023`
  - `https://opendata.banjarnegarakab.go.id/dataset/banyaknya-kerusakan-rumah-dalam-peristiwa-bencana-2018-2023`
- **TODO:** Download CSV dan parse otomatis, atau update data dengan angka real

### 4. EWS Dashboard Monitor - Data Real-time
- **Status:** Sudah berfungsi dengan local store
- **TODO:**
  - Setup polling lebih cepat jika diperlukan
  - Tambahkan notifikasi saat nilai sensor melewati threshold
  - Integrasi dengan database permanen

### 5. Deployment ke Vercel
- **Status:** Belum di-deploy
- **TODO:**
  - Push ke GitHub
  - Connect ke Vercel
  - Setup ENV variables di Vercel
  - Setup database Neon/Supabase

---

## 🔧 Cara Menjalankan Development

```bash
# 1. Install dependencies (jika belum)
npm install

# 2. Jalankan dev server
npm run dev -- -p 3001

# 3. Buka browser
http://localhost:3001/sungai

# 4. Login
Username: orionversa
Password: orionbanjarnegara1
```

---

## 📝 Catatan Penting

1. **Semua API sudah menggunakan local store** sebagai fallback karena database belum ada
2. **ESP32 sudah berhasil mengirim data** ke endpoint `/sungai/api/ews/push`
3. **Data bencana 2025 sudah ditambahkan** dengan koordinat yang sesuai dengan `peta_desa.geojson`
4. **Warna batas desa** sudah diganti ke abu-abu netral (`#94a3b8`) agar tidak sama dengan sungai
5. **Halaman Statistik** sudah lengkap dengan 10 grafik dan 1 tabel ringkasan
6. **Halaman Analisis** sudah berfungsi untuk: Profil Risiko Desa, Kerentanan Infrastruktur, Prediksi Cuaca, Gempa Terkini
7. **Lereng Terjal** belum berfungsi karena belum ada data DEM

---

## 🆘 Troubleshooting Umum

### Server tidak bisa start
```bash
# Hapus cache Next.js
rmdir /s /q .next
npm run dev -- -p 3001
```

### ESP32 tidak bisa connect
- Pastikan URL benar: `http://192.168.1.66:3001/sungai/api/ews/push`
- Pastikan ESP32 dan PC di jaringan yang sama
- Cek IP PC dengan `ipconfig`

### Data EWS tidak muncul di Monitor
- Cek file `.localdata/store.json` → pastikan `ewsNodes` tidak kosong
- Refresh browser untuk mengambil data terbaru
- Pastikan ESP32 masih mengirim data (cek Serial Monitor)

### Error "Cannot read properties of null"
- Biasanya karena `formData` null di Admin panel
- Pastikan sudah klik "Tambah Perangkat" sebelum mengisi form

---

**Dokumen ini dibuat untuk kelanjutan development. Silakan dilanjutkan sesuai prioritas.**
