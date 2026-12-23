# Keputusan HK-RIS

## 2026-12-06: dari user (lewat sesi perencanaan)
- Nama **HK-RIS**. Tiga peran: karyawan (absen), HR (data + laporan), owner (dashboard saja).
- Web **PWA** di HP, bukan app native.
- Selfie **hanya bukti**, tanpa face recognition. Alasannya: data biometrik termasuk data pribadi spesifik menurut UU PDP, sehingga kewajibannya jauh lebih berat.
- Jadwal memakai **shift sederhana**: shift dibaca dari jam absen (rencana shift per karyawan opsional), dan tiap karyawan punya satu hari libur mingguan (bawaan Selasa, hari tutup Hutan Kertas). HR bisa menambah pengecualian per tanggal di grid jadwal.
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
- **Shift lewat tengah malam**: akhir shift dihitung di hari berikutnya, dan absen pulang boleh sampai absen masuk shift pertama hari berikutnya dibuka (HK: 07:00). Lewat dari itu catatan lama dianggap lupa pulang, HR yang mengisi, dan karyawan langsung bisa absen masuk.
- **Kehadiran %** = hadir ÷ (hari terjadwal − izin/sakit/cuti di hari terjadwal).
- **Hari ini** baru dinilai setelah ada absen atau izin. Hari ini tidak pernah langsung dihitung "tanpa keterangan".
- **Koreksi HR** memakai snapshot shift di catatan lama selama jam masuknya tetap. Kalau jam masuk diubah atau belum ada catatan, shift dibaca lagi dari jam masuk.

## Terbuka
- Teks pemberitahuan privasi perlu ditinjau HR atau penasihat hukum perusahaan.
- Kontak penanggung jawab data diisi di Pengaturan. Nilai bawaannya "HR Hutan Kertas".
- Belum ada deteksi fake GPS. Kalau dibutuhkan, opsinya app Android native.

## 2026-12-22 — peran disederhanakan

- **Karyawan**: absen (email + PIN).
- **HR**: karyawan yang aksesnya dinaikkan. Satu akun (email + password) untuk absen sendiri dan memantau karyawan. Datanya tetap ada di tabel `employees`.
- **Superadmin** (`admin`, dari `ADMIN_LOGIN`): panel HR + satu-satunya yang menambah/mencabut akun HR. Tidak absen.
- **Owner**: tidak dipakai. Login ditolak dan `/owner` selalu 404; kodenya disimpan. Rencana: aplikasi terpisah untuk monitoring absensi dan penjualan HK-POS.
- Template impor: sheet "Akun HR & Owner" diganti "Akun HR" (NIK karyawan). Format lama ditolak dengan pesan jelas.
- **Login semua akun = email `nama@hutankertas.id`**, sama dengan HK-POS. Domain ditambahkan otomatis bila hanya nama yang diketik. Migrasi 2 mengubah username lama. NIK tetap jadi kunci data karyawan, bukan login.
- **Mode uji lokasi** (Lokasi & privasi, hanya Superadmin): absen diterima tanpa cek lokasi untuk semua akun, mati sendiri setelah 2 jam, tercatat di audit, dan absen yang lokasinya tidak lolos ditandai "Uji" (`attendance.source = uji`). Absen uji tetap ikut dihitung di laporan.
- **Long shift**: shift 1 yang diteruskan ke shift 2 dan pulang paling cepat 60 menit sebelum shift 2 selesai (HK: mulai 00:00). Pulang sebelum itu tetap shift 1 biasa; jam kerjanya tetap tercatat. Dicatat satu baris, tanpa hitungan pulang cepat. Shift 2 tidak punya long shift.
- **Lembur** = masuk di hari libur (libur mingguan atau pengecualian HR). Jamnya bebas, tanpa telat/pulang cepat; jumlah hari dan menitnya ada di laporan.
- **Kamera**: depan (bawaan) atau belakang, tetap foto langsung tanpa galeri.
- **Tampilan** (23 Des 2026, menggantikan versi 22 Des): susunan aplikasi HR (kepala hijau, kartu shift, menu ikon, rekap) dengan warna poster Soft Opening: hijau `#034A3B`, krem kertas `#E4CAAB`, putih, kuning `#FFD00A` untuk aksi utama di atas hijau dan absen pulang. Motifnya kotak kalender: garis miring di bidang hijau (`.kotak`), hari ini = kotak hijau (`Kalender`). Menu hanya berisi fitur yang sudah ada. Status hari dihitung di satu tempat (`ringkasHari`). Logo selalu versi putih di atas hijau karena tulisan "kertas" tidak terbaca di latar terang.
- **Login** memakai susunan Instagram (permintaan pemilik): logo, dua kolom, tombol bulat penuh, tombol garis di bawah. Tidak ada pendaftaran sendiri, jadi tombol bawah = pemberitahuan privasi.
- **Kamera absen** satu layar penuh: buka, ambil foto, cek, kirim. Tombol absen mati bila sudah pasti di luar area atau akurasi buruk, kecuali mode uji.
- **Foto profil** (`/saya/foto`, opsional): dipasang dan dihapus pemiliknya; dari galeri atau kamera, dipotong 512×512 di HP. Tabel `avatars` (migrasi 3) terpisah dari selfie absen supaya tidak ikut terhapus masa simpan. Terlihat oleh pemilik dan panel HR saja. Dihapus saat karyawan dinonaktifkan. Teks privasi ditambah tanpa menaikkan `CONSENT_VERSION` karena aplikasi belum dipakai karyawan.
- **Kedalaman dan gerak**: tiga bayangan (`--e1/--e2/--e3`), tombol punya tepi bawah yang masuk saat ditekan, bidang hijau (`.kotak`) memakai bayangan ranting eukaliptus (`public/brand/bayangan-daun.svg`, buatan sendiri) yang bergoyang pelan. Cahaya di Beranda ikut jam: pagi 5–10, siang 10–15, sore 15–18, malam. Gerak yang berulang hanya daun, detik jam, titik "sedang bekerja", dan pencarian GPS; semuanya mati bila HP memilih kurangi gerakan.
- **Kemajuan shift** (`kemajuan-shift.tsx`): lama kerja dan sisa jam, hanya tampil antara absen masuk dan pulang.
- **Rapikan tampilan** (23 Des 2026): menit ditulis `mnt` dan jam `j` supaya tidak tertukar dengan meter. Tabel berkelas `tumpuk` menjadi susunan per baris di HP. Tombol di tabel tipis tanpa ketebalan. Ubah karyawan memakai jendela (`<dialog>`). Log audit menampilkan kalimat biasa (`AKSI_LABEL`); kode aksi tetap di database. "Perlu ditindak" merangkum yang belum absen jadi satu baris karena namanya sudah ada di tabel. CSV tetap dalam menit.
