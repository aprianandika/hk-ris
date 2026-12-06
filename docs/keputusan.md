# Keputusan HK-RIS

## 2026-12-06: dari user (lewat sesi perencanaan)
- Nama **HK-RIS**. Tiga peran: karyawan (absen), HR (data + laporan), owner (dashboard saja).
- Web **PWA** di HP, bukan app native.
- Selfie **hanya bukti**, tanpa face recognition. Alasannya: data biometrik termasuk data pribadi spesifik menurut UU PDP, sehingga kewajibannya jauh lebih berat.
- Jadwal memakai **shift sederhana**: tiap karyawan punya shift bawaan dan satu hari libur mingguan (bawaan Selasa, hari tutup Hutan Kertas). HR bisa menambah pengecualian per tanggal di grid jadwal.
- Database **MySQL** (pola JTW Karir Kantor, siap Hostinger).
- Radius **250 m** dari pin Hutan Kertas. Foto disimpan **30 hari**.
- Logo resmi: `HK LOGO 2026`. Palet diambil dari logo: hijau #00674F, kuning #FFD00A.

## 2026-12-06: persiapan deploy (permintaan user)
- Deploy memakai **data asli**. Data diisi lewat **template Excel** (`public/template/Template-Data-HK-RIS.xlsx`), lalu diunggah di menu Karyawan → Impor.
  - Pembaca `.xlsx` ditulis sendiri (`src/lib/impor/xlsx.ts`: ZIP + zlib bawaan Node), sehingga tidak ada paket baru.
  - Impor bersifat all-or-nothing saat ada kesalahan. File yang sama aman diunggah ulang karena NIK/username/nama shift yang sudah ada dilewati.
- Alamat produksi: **domain Hutan Kertas** (subdomain `absen.…`). Nama domainnya belum ditentukan.
- `SEED_DEMO` diabaikan saat `NODE_ENV=production`, kecuali ada `DEMO_DI_PRODUKSI=ya`.
- Header keamanan (Permissions-Policy kamera/lokasi hanya untuk situs sendiri, X-Frame-Options DENY, HSTS) dipasang di `next.config.ts`.

## 2026-12-06: target deploy VPS (permintaan user)
- Server: **VPS Hostinger milik akun lain** (kolaborasi), Ubuntu 24.04 LTS. Skrip ada di `deploy/vps/`.
  - Node 22 dipasang terisolasi, aplikasi hanya mendengarkan di 127.0.0.1 (`HOST` di `server.cjs`), dan Nginx + Certbot menyediakan HTTPS.
  - Deploy memakai pola rilis + symlink dengan rollback otomatis bila health check gagal.
  - Backup mysqldump harian disimpan 14 hari.
  - Konfigurasi milik pemilik VPS (Nginx situs lain, firewall, Node sistem) tidak disentuh.
- Konsekuensi privasi: root VPS bisa membaca data HK-RIS. Disarankan ada kesepakatan tertulis dengan pemilik VPS.
- Skrip baru dicek sintaksnya (`bash -n`). Mesin pengembang tidak punya WSL/Docker, jadi skrip belum pernah dijalankan di Ubuntu sungguhan; uji pertama terjadi saat setup di VPS.

## 2026-12-06: Admin HR = superadmin (permintaan user)
- Peran baru `admin` (label "Admin HR"): semua hak HR, ditambah satu-satunya yang boleh membuat dan mengelola akun HR & Owner.
  - Ini berlaku untuk menu Akun HR & Owner dan untuk sheet Akun di impor.
  - HR biasa tidak melihat menu itu, dan URL-nya menjawab 404.
- Akun `ADMIN_LOGIN` dibuat sebagai admin. Kalau akun dengan username itu sudah ada sebagai `hr`, peran itu dinaikkan saat start.
- Admin tidak bisa membuat admin lain. Akun admin juga tidak bisa di-reset atau dinonaktifkan lewat menu, termasuk oleh admin itu sendiri.

## Penyimpangan dari rencana
- **Foto disimpan di database (MEDIUMBLOB), bukan di folder `storage/`.** Hosting Node seperti Hostinger mengganti folder aplikasi saat deploy ulang, jadi foto di disk bisa hilang. Dengan masa simpan 30 hari, ukurannya tetap kecil: 15 karyawan × 2 foto × 30 hari × ~40 KB ≈ 36 MB.
- Owner tidak memakai fungsi mask NIK/HP karena dashboard owner memang tidak menampilkan NIK atau nomor HP.
- Semua form memakai `useFormSubmit` (`src/lib/use-form.ts`), bukan `<form action>`. Alasannya: React 19 mengosongkan isian setelah submit, termasuk saat hasilnya error. E2E menemukan masalah ini di form ganti PIN.

## Aturan hitung
- **Telat** = jam masuk lewat dari jam mulai + toleransi. Menit telat dihitung dari jam mulai shift.
- **Pulang cepat** = jam pulang sebelum jam selesai shift.
- **Shift lewat tengah malam**: akhir shift dihitung di hari berikutnya, dan absen pulang mencari catatan masuk dalam 20 jam terakhir.
- **Kehadiran %** = hadir ÷ (hari terjadwal − izin/sakit/cuti di hari terjadwal).
- **Hari ini** baru dinilai setelah ada absen atau izin. Hari ini tidak pernah langsung dihitung "tanpa keterangan".
- **Koreksi HR** memakai snapshot shift yang ada di catatan lama. Kalau belum ada catatan, dipakai shift efektif pada tanggal itu.

## Terbuka
- Teks pemberitahuan privasi perlu ditinjau HR atau penasihat hukum perusahaan.
- Kontak penanggung jawab data diisi di Pengaturan. Nilai bawaannya "HR Hutan Kertas".
- Belum ada deteksi fake GPS. Kalau dibutuhkan, opsinya app Android native.
