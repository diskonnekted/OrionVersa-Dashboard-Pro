# Perbaikan OrionVersa Dashboard Pro

Tanggal: 20 Desember 2026
Ruang lingkup: `OrionVersa-Dashboard-Pro` (Next.js, basePath `/sungai`)
Status ringkas: **P0 selesai · P1 selesai sebagian · P2 sebagian · P3 belum**

Keterangan status: ✅ selesai · 🟡 sebagian / butuh keputusan · ⏳ belum dikerjakan

---

## Ringkasan prioritas

| Prioritas | Area | Status |
| --- | --- | --- |
| P0 | Autentikasi admin & proteksi API | ✅ |
| P1 | Data hardcoded, penanganan error fetch, aset/layer | 🟡 |
| P2 | Konsolidasi konfigurasi (`DISASTER_YEARS`, basePath) | 🟡 |
| P3 | Peringatan ESLint (91 warning, 0 error) | ⏳ |

---

## P0 · Keamanan & autentikasi admin ✅

Prinsip yang dipakai: halaman admin dilindungi password, halaman lain publik.

### Temuan dan perbaikan

1. **Panel admin mempercayai `localStorage("orion_user")` dan default role ADMIN.**
   - Lokasi: `src/components/DashboardAdmin.tsx`
   - Perbaikan: data localStorage tidak lagi dipakai sebagai bukti login. Panel kini memeriksa sesi lewat `GET /sungai/api/auth/session` dan menampilkan form password sebelum panel terbuka.

2. **Password disimpan apa adanya (plaintext).**
   - Lokasi: `src/app/api/auth/login/route.ts`
   - Perbaikan: `src/lib/password.ts` menambahkan hash scrypt (`scrypt:<salt>:<hash>`), verifikasi constant-time, dan upgrade otomatis hash legacy saat login berhasil.

3. **Tidak ada sesi bertanda tangan.**
   - Perbaikan: `src/lib/session.ts` membuat cookie `ov_session` berisi payload `{id, username, name, role, authMode, exp}` dengan HMAC-SHA256 (Web Crypto), berlaku 8 jam, `HttpOnly`, `SameSite=Lax`, `Secure` bila HTTPS. `AUTH_SECRET` wajib di produksi.

4. **Endpoint login/logout/sesi belum lengkap.**
   - `src/app/api/auth/login/route.ts` (ditulis ulang): validasi input → 400, verifikasi user DB/env → cookie sesi, error generik, database tidak tersedia → 503 (bukan 500).
   - `src/app/api/auth/logout/route.ts` (baru): POST menghapus cookie.
   - `src/app/api/auth/session/route.ts` (baru): GET mengembalikan user aktif tanpa cache.

5. **API admin bisa dipanggil tanpa login.**

   | Endpoint | Guard |
   | --- | --- |
   | `api/admin/devices` | POST & DELETE wajib admin; **GET sengaja publik** karena dipakai `DashboardMonitor` |
   | `api/admin/features` | GET, POST, DELETE wajib admin |
   | `api/admin/markers` | POST & DELETE wajib admin |
   | `api/reports` | DELETE dan update lewat POST wajib admin; GET publik |

### Bukti verifikasi

- `npx tsc --noEmit` bersih.
- Uji dengan server dev `localhost:3000`:
  - API admin tanpa cookie → **401**
  - Dengan cookie sesi admin valid → **200**
  - Login dengan body kosong → **400**
  - Login password salah saat database mati → **503** (sebelumnya 500)
  - Logout → cookie terhapus

### Tindak lanjut

- Ganti password admin bawaan/seed sebelum dipakai produksi.
- Token GitHub yang pernah diberikan untuk push sebaiknya dicabut setelah selesai.

---

## P1 · Data, aset, dan halaman 🟡

### Sudah diperbaiki

1. **Halaman statistik seluruhnya hardcoded** (`src/app/statistik/page.tsx`).
   - Sebelumnya: angka bencana, korban, kerusakan, dan korelasi ditulis tangan, mengklaim sumber OpenData 2018–2023 sementara footer menulis 2021–2025.
   - Sekarang: halaman client memuat enam arsip `public/data/bencana-banjarnegara-{2021..2026}.normalized.geojson` lewat `fetchJsonSafe`, lalu menghitung agregat nyata per tahun, per jenis bencana, dan per kecamatan (nama kecamatan dipetakan dari teks lokasi).
   - Metrik **korban jiwa dan kerusakan rumah dihapus** karena tidak tersedia di arsip ternormalisasi; menghitungnya dari data ini akan mengarang angka.
   - Catatan data ditampilkan di halaman: lokasi berupa teks bebas, tanggal hanya granularitas tahun, dan kelengkapan arsip berbeda antar tahun sehingga penurunan tahunan bukan otomatis tren bencana.

2. **Fetch data tanpa penanganan error yang seragam.**
   - `src/lib/fetchJsonSafe.ts` (baru) menjadi helper bersama: fallback aman, opsi `noStore`/`cacheBust`, dan `console.warn` untuk HTTP error, content-type bukan JSON, serta exception.
   - `DashboardAnalysis`, `MapComponent`, `DashboardMonitor`, dan `DashboardAdmin` memakai helper yang sama.

3. **Kegagalan backend di-cache atau menyamar sebagai data kosong.**
   - `src/app/api/reports/route.ts`: GET mengembalikan **503 JSON** saat database gagal (sebelumnya `[]`).
   - `src/app/api/proxy/rainfall-forecast/route.ts`: kegagalan upstream → **502** dengan header no-store (sebelumnya hasil gagal ikut ter-cache 900 detik).

### Layer yang hilang / belum ketemu (hasil audit)

Audit entri layer aktif di `src/components/DashboardExplorer.tsx` terhadap isi `public/data`:

- **0 file layer lokal hilang.** Semua entri aktif yang menunjuk file lokal ditemukan.
- **`KAB. BANJARNEGARA/kontur_full` — belum ketemu.** Entrinya nonaktif (dikomentari) karena file GeoJSON-nya tidak ada. Yang tersedia hanya shapefile mentah `KAB. BANJARNEGARA/KONTUR_LN_25K.shp` (~68 MB); layer detail baru bisa diaktifkan setelah dikonversi ke GeoJSON.
- **3 layer BNPB ArcGIS ImageServer tidak dapat diandalkan** (`bahaya_banjir`, `bahaya_cuaca`, `bahaya_longsor`):
  - `layer_bahaya_cuaca_ekstrim` → HTTP **500**
  - `layer_bahaya_tanah_longsor` → HTTP **500**
  - `layer_bahaya_banjir` → **timeout** saat dicek ulang
  - Ini kegagalan di sisi upstream BNPB, bukan file yang hilang. Perlu keputusan: hapus entri, atau sediakan fallback/catatan saat layanan mati.
- Checkbox **Batas Administrasi (BNPB)** sudah dihapus dari daftar sesuai permintaan; entri konfigurasi BNPB lain masih ada.
- Direktori tile `dem_tiles`, `hand_merit`, `s1_freq` ada.

### Catatan aset

- `public/data` berukuran sangat besar (±474 MB). Untuk repo GitHub, migrasikan ke **Git LFS** atau hosting aset terpisah agar riwayat git tidak membengkak.
- Ada direktori tak terlacak `OrionVersa-Dashboard-Pro-main/` (**3,3 GB**, salinan lama + `node_modules`, tanpa `.git`). Jangan di-commit; hapus atau masukkan ke `.gitignore` setelah dipastikan bukan cadangan yang masih dibutuhkan.

---

## P2 · Konsolidasi konfigurasi 🟡

1. **`DISASTER_YEARS` diduplikasi di beberapa komponen.**
   - Duplikat di `DashboardAdmin`, `DashboardAnalysis`, `DashboardExplorer`, dan `statistik`.
   - Perbaikan: `src/lib/constants.ts` (baru) menjadi satu sumber kebenaran; keempat file mengimpornya. Halaman statistik membalik urutan menjadi kronologis untuk grafik.

2. **basePath `/sungai` masih hardcoded di banyak komponen.**
   - `src/lib/constants.ts` kini menyediakan `BASE_PATH`, `DATA_PATH`, `API_PATH`, `SVG_PATH`.
   - Migrasi penuh ke konstanta ini **belum** dilakukan karena menyentuh puluhan string (URL fetch, `src` ikon di JSX, tile layer) dan diff mekanis yang besar. Halaman statistik dan kode baru memakai path terpusat; file lama masih menulis `"/sungai/..."` langsung.
   - Rekomendasi: migrasi per komponen sambil menguji di browser, atau memakai helper `assetPath()`.

---

## P3 · ESLint ⏳

`npx eslint src` → **91 warning, 0 error** (2 warning `prefer-const` sudah diperbaiki otomatis dengan `eslint --fix`).

Kategori utama:

- `<img>` tanpa optimisasi (`@next/next/no-img-element`)
- import/variabel tidak terpakai
- dependency `useEffect`/`useMemo` tidak lengkap (`exhaustive-deps`)
- `prefer-const`

Belum dibersihkan karena berisiko mengubah perilaku (khususnya `exhaustive-deps` dan konversi `<img>` ke `next/image` yang berinteraksi dengan basePath). Dua warning dapat diperbaiki otomatis dengan `eslint --fix`.

---

## Verifikasi akhir

```bash
cd OrionVersa-Dashboard-Pro
npx tsc --noEmit          # bersih
npx eslint src           # 0 error, 91 warning
```

Uji halaman: `GET http://localhost:3000/sungai/statistik` → HTTP 200, dan aset arsip `/sungai/data/bencana-banjarnegara-2026.normalized.geojson` → HTTP 200.

Status git: commit terakhir yang sudah di-push adalah `c64063c`. Perubahan P0–P2 di atas belum di-commit.
