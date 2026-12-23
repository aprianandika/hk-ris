# HK-RIS — HRIS sederhana Hutan Kertas

Absensi karyawan Hutan Kertas (Kutamekar, Ciampel, Karawang) dari HP, dengan tiga peran:

| Peran | Masuk dengan | Bisa apa |
|---|---|---|
| **Karyawan** | email + PIN 6 angka | Absen masuk/pulang **hanya di dalam radius** Hutan Kertas + selfie; lihat riwayat sendiri |
| **Superadmin** | email + password (akun dari `ADMIN_LOGIN`) | Semua yang bisa HR **+ satu-satunya yang bisa menambah & mencabut akun HR** (menu Akun HR, sheet Akun HR di impor). Tidak absen. |
| **HR** | email + password | Karyawan yang aksesnya dinaikkan: **absen sendiri** + kelola karyawan (buat/reset PIN), shift, jadwal, izin/sakit/cuti; lihat data absensi + foto + jarak; koreksi; laporan bulanan (CSV/cetak); pengaturan lokasi & privasi; log audit. Tidak bisa membuat akun HR/Owner (menu itu 404). |
| ~~Owner~~ | — | Tidak dipakai sejak 2026-12-22 (login ditolak). Monitoring absensi + penjualan POS untuk owner direncanakan sebagai aplikasi terpisah. |

Stack: Next.js 16.4.6 (satu aplikasi) + MySQL/MariaDB (`mysql2`), TypeScript. Pola sama dengan JTW Karir Kantor; geofence & CSV disalin dari FisioKu. Tanpa dependensi tambahan: kamera, GPS, dan kompres foto memakai API browser.

## Cara kerja absen

1. Karyawan membuka aplikasi (PWA: "Tambahkan ke Layar Utama"), lalu GPS dibaca **hanya selama halaman Absen terbuka**.
2. Jarak ke titik Hutan Kertas dihitung. Bawaan: pin Google Maps `-6.3633882, 107.3316122`, radius **250 m**, akurasi GPS maksimal 100 m.
3. Selfie diambil live dari kamera depan, tanpa opsi galeri, lalu dikompres menjadi JPEG 480×640.
4. **Server memeriksa ulang semuanya** sebelum absen dicatat:
   - lokasi dan akurasi;
   - foto harus JPEG dengan ukuran wajar;
   - shift dibaca dari jam absen: 1 jam sebelum sampai 1 jam sesudah jam mulai = shift itu; di luar itu shift yang sedang berjalan (telat);
   - masuk dan pulang masing-masing sekali per hari.

   Jam yang dicatat selalu jam server.
5. Status dihitung dari shift: tepat waktu atau telat (lewat toleransi), pulang cepat, tidak absen pulang, long shift, atau lembur (masuk di hari libur).

**Batasan jujur.** Browser tidak bisa mendeteksi aplikasi *fake GPS*. Mitigasinya: selfie, cek akurasi, jam server, dan review HR. Kalau perlu lebih ketat, jalurnya aplikasi Android native.

## Perlindungan data (UU 27/2022 PDP, UU ITE Pasal 26)

- Karyawan wajib menyetujui pemberitahuan privasi saat login pertama. Isinya: data yang diambil, tujuan, siapa yang melihat, masa simpan, dan hak karyawan. Versi persetujuan dicatat.
- Lokasi diambil **hanya saat menekan tombol absen**, tanpa pelacakan latar belakang.
- Selfie **bukan** biometrik: tidak ada face recognition. Foto disimpan di database (tabel `photos`) dan hanya dilayani lewat `/api/foto/[id]` untuk HR atau pemilik foto. Owner dan karyawan lain mendapat 404.
- Setiap kali HR membuka foto, mengoreksi absensi, atau mengubah data, aksinya tercatat di **log audit**.
- Foto **dihapus otomatis setelah 30 hari** (bisa diatur 7–365 hari). Jam dan status kehadiran tetap tersimpan untuk laporan.
- Teks pemberitahuan ada di `src/components/privasi-teks.tsx` (publik di `/privasi`). Statusnya **draf operasional**: minta HR atau penasihat hukum perusahaan meninjaunya sebelum dipakai resmi. Lihat `docs/privasi.md`.
- Kamera dan GPS hanya berjalan di **HTTPS**, jadi hosting wajib memakai SSL.

## Menjalankan lokal

```bash
npm ci
# env: salin .env.example → isi DB_*; atau pakai launcher preview:
node scripts/launch.mjs <file-env.json> node_modules/next/dist/bin/next dev . --port 3440 --hostname localhost
```

- Saat server start, migrasi dan seed berjalan otomatis (`src/lib/db/setup.ts`):
  - shift bawaan Pagi 09–17 dan Sore 14–22, toleransi 10 menit;
  - akun **Superadmin** dari `ADMIN_LOGIN` — akun yang sudah ada dengan username itu otomatis dijadikan admin;
  - kalau `SEED_DEMO=on`: 12 karyawan fiktif + absensi sejak bulan lalu.
- Status database bisa dicek di `/healthz` saat memakai `server.cjs`.

## Verifikasi

```bash
npm run verify                      # typecheck + vitest + next build
HK_ENV_FILE=<env.json> node scripts/flows.mjs http://localhost:3440   # E2E lewat UI (Chrome headless)
```

E2E memakai kamera palsu Chrome dan override GPS. Alurnya:

1. HR membuat shift uji dan karyawan baru.
2. Login pertama karyawan → ganti PIN (PIN berurutan ditolak) → setuju privasi.
3. Uji tolak: klien nakal mengirim koordinat 500 m, akurasi ±300 m, dan absen masuk ganda. Ketiganya ditolak server.
4. Absen di dalam area diterima (telat dihitung), lalu absen pulang.
5. HR membuka foto, dan aksesnya tercatat di audit.
6. Karyawan lain dan tamu ditolak membuka foto.
7. Total CSV cocok dengan laporan.

Screenshot hasil E2E tersimpan di `.tmp/flows/`. Ikon PWA dibuat ulang dengan `node scripts/make-icons.mjs` dari `public/brand/hk-logo-white.svg`.

## Deploy & data asli

**Produksi `absen.hutankertas.id`: [docs/deploy-docker.md](docs/deploy-docker.md)**. Server Docker bersama dengan proxy `yuka-proxy`; skripnya di `deploy/docker/`.

Jalur lain (tidak dipakai untuk server itu):
- **VPS Ubuntu 24.04** (termasuk VPS milik akun Hostinger lain yang dibagi aksesnya): [docs/deploy-vps.md](docs/deploy-vps.md). Skripnya di `deploy/vps/`: `setup.sh` sekali jalan, `deploy.sh` untuk update/rollback, `harian.sh` untuk backup + pembersihan foto, ditambah unit systemd dan situs Nginx.
- **Hosting Node.js Hostinger** (hPanel): [docs/deploy-hostinger.md](docs/deploy-hostinger.md).

Keduanya memakai domain Hutan Kertas + SSL, login admin pertama, lalu impor data asli.

Data asli (shift, karyawan, akun HR, kontak data) diisi lewat **template Excel**. Unduh dari menu Karyawan → Impor, atau dari `public/template/Template-Data-HK-RIS.xlsx`, yang dibuat ulang dengan `python scripts/make-template.py`.

Saat impor:
- Seluruh file diperiksa dulu. Kalau ada kesalahan, tidak ada yang tersimpan.
- Data yang sudah ada dilewati, jadi file yang sama aman diunggah ulang.
- PIN/password sementara tampil sekali sebagai lembar cetak.

Data demo tidak pernah masuk ke produksi: `SEED_DEMO` diabaikan saat `NODE_ENV=production`.

## Struktur

```
src/lib/hadir/     aturan.ts (geofence, shift, status) · rekap.ts · waktu.ts (WIB) · geo.ts · data.ts · demo.ts
src/lib/db/        schema.ts (migrasi) · setup.ts (seed) · repo.ts · auth.ts (scrypt, sesi, PIN) · pool.ts
src/app/(karyawan) /absen /riwayat /saya        — mobile-first
src/app/(panel)    /hr/* (HR) · /owner (ditutup)
src/app/api        foto/[id] (terproteksi) · cron/purge
public/brand       logo resmi Hutan Kertas 2026 (disalin, tidak diubah)
```
