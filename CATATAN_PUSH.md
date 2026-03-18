# Catatan Perubahan (Deploy & Operasional)

## Login

- Halaman login kembali menggunakan Username/Password.
- Endpoint login mendukung 2 mode:
  - Mode ENV (disarankan untuk akun operator awal): set ENV di Vercel
    - `FALLBACK_ADMIN_USERNAME=orionversa`
    - `FALLBACK_ADMIN_PASSWORD=orionbanjarnegara1`
  - Mode DB: login menggunakan data tabel `User` di PostgreSQL.

## Penghematan Outgoing (Vercel)

- Polling realtime dibatasi dan tidak berjalan saat tab browser tidak aktif.
- Cek notifikasi memakai endpoint ringkas:
  - `GET /sungai/api/ews/push?summary=1`
  - `GET /sungai/api/reports/summary`
- Proxy eksternal/landslide diberi cache CDN (s-maxage) agar tidak menarik data besar berulang-ulang.
- Firmware EWS diubah agar mengirim data hanya saat ada perubahan signifikan/alert, dengan keepalive periodik.

## Catatan Keamanan

- Jangan commit file `.env` (sudah di-ignore).
- Jika kredensial database sempat dibagikan, lakukan rotate/reset password di provider DB.

