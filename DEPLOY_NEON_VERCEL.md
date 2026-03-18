# Deploy ke Vercel dengan Neon Postgres (Tanpa Upgrade Vercel DB)

File ini menjelaskan cara mengganti database dari `db.prisma.io` ke **Neon Postgres** untuk project ini.

Penting: nilai koneksi database adalah **secret**. Jangan pernah commit ke GitHub (jangan taruh di kode / vercel.json / .env yang ikut repo).

## 0) Rotate Password Neon (Wajib, karena sudah pernah terbagi)

Jika password DB pernah dikirim lewat chat/WA/dll, anggap sudah bocor.

- Buka Neon → Project → Settings/Security
- Rotate/Reset password user
- Setelah itu update ENV di Vercel dan lokal.

## 1) Variabel ENV yang Dipakai Aplikasi

Project ini membaca koneksi DB dari Prisma:
- `POSTGRES_PRISMA_URL` (pooled/pooler)
- `POSTGRES_URL_NON_POOLING` (direct/unpooled)

Lihat: `prisma/schema.prisma` (datasource db).

## 2) Mapping dari Neon ke ENV Project

Dari Neon biasanya Anda dapat:
- `DATABASE_URL` (host mengandung `-pooler`)
- `DATABASE_URL_UNPOOLED` (host tanpa `-pooler`)
- `POSTGRES_PRISMA_URL` (varian pooler khusus Prisma)

Set seperti ini:
- `POSTGRES_PRISMA_URL` = `POSTGRES_PRISMA_URL` (atau `DATABASE_URL` pooler)
- `POSTGRES_URL_NON_POOLING` = `DATABASE_URL_UNPOOLED` (atau `POSTGRES_URL_NON_POOLING`)

## 3) Set ENV di Vercel (Ini yang Anda cari “di sebelah mana”)

Karena ENV Vercel tersimpan di dashboard Vercel, ini tidak bisa “diubah dari GitHub” tanpa akses akun Vercel.

Langkahnya:
1. Vercel → pilih project `orionversapro`
2. Settings → Environment Variables
3. Cari dan **Edit**:
   - `POSTGRES_PRISMA_URL`
   - `POSTGRES_URL_NON_POOLING`
4. Isi dengan value Neon yang sesuai mapping di atas
5. Pilih Environment: minimal **Production** (tambahkan Preview jika perlu)
6. Save

## 4) Redeploy

Setelah ENV diubah, lakukan redeploy:
- Vercel → Deployments → Redeploy (disarankan)

Atau push commit baru dari GitHub juga akan trigger deploy, tapi ENV baru tetap harus sudah benar dulu.

## 5) Sync Schema Prisma ke Neon (Sekali Saja)

Di komputer lokal (project repo):
1. Buat file `.env` berdasarkan `.env.example` (jangan commit)
2. Isi `POSTGRES_PRISMA_URL` dan `POSTGRES_URL_NON_POOLING` sesuai Neon
3. Jalankan:

```bash
npx prisma db push
npx prisma generate
```

## 6) Seed Admin (Opsional)

Jika butuh user admin awal:

```sql
INSERT INTO "User"(username, password, name, role)
VALUES ('admin', 'admin123', 'Admin', 'ADMIN')
ON CONFLICT (username) DO NOTHING;
```

## 7) Verifikasi

1. Cek health endpoint:
   - `https://orionversapro.vercel.app/sungai/api/health/db`
   - Harus `ok: true` dan `db: "up"`

2. Jika masih menunjuk `db.prisma.io:5432`, berarti:
   - Anda belum update ENV di Vercel (Production), atau
   - Belum redeploy setelah update ENV.

