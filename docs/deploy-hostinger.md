# Deploy HK-RIS ke Hostinger + domain Hutan Kertas (data asli)

> Panduan ini untuk fitur **Node.js app di paket hosting** Hostinger. Untuk **VPS** (termasuk VPS akun lain yang dibagi aksesnya), pakai [deploy-vps.md](deploy-vps.md). Langkah 5–7 di bawah (pengaturan, impor data asli, uji di lokasi) berlaku untuk keduanya.

Target: `https://absen.<domain-hutan-kertas>` (contoh: `absen.hutankertas.id`; ganti dengan domain sebenarnya). Kamera dan GPS di HP **hanya berjalan di HTTPS**, jadi SSL wajib aktif sebelum karyawan mulai absen.

Waktu yang dibutuhkan ±1 jam, belum termasuk propagasi DNS.

---

## 0. Yang perlu disiapkan

- [ ] Akun Hostinger dengan paket yang mendukung **Node.js web app** (Business/Cloud). Bisa memakai akun yang sama dengan JTW Karir.
- [ ] Akses pengaturan DNS domain Hutan Kertas: hPanel Hostinger, atau registrar tempat domain dibeli.
- [ ] Repo GitHub privat berisi HK-RIS.
- [ ] Data asli diisi di `Template-Data-HK-RIS.xlsx` (bisa menyusul setelah online, lihat langkah 6).

## 1. Database MySQL

1. hPanel → **Databases → MySQL Databases** → buat database dan user baru, mis. `u…_hkris`. Catat nama database, user, dan password.
2. Password database tidak akan ditampilkan lagi. Kalau lupa, buka **MySQL Users → ⋮ → Change password**.

Tidak perlu impor SQL. Tabel dibuat otomatis saat aplikasi pertama kali jalan.

## 2. Aplikasi Node.js

1. hPanel → **Websites → Add website → Node.js app**, lalu hubungkan ke GitHub.
2. Pastikan **Hostinger GitHub App diberi akses ke repo HK-RIS**: GitHub → Settings → Applications → Hostinger → Repository access.
3. Isi pengaturan build:

| Pengaturan | Nilai |
|---|---|
| Branch | `main` |
| Node.js | 22.x |
| Build command | `npm run build` |
| Start / entry file | `server.cjs` |
| Package manager | npm |

4. **Environment variables.** Simpan; setiap kali disimpan, aplikasi di-deploy ulang.

| Nama | Nilai |
|---|---|
| `DB_HOST` | `127.0.0.1` (bukan `localhost`) |
| `DB_PORT` | `3306` |
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | dari langkah 1 |
| `ADMIN_LOGIN` | email Superadmin pertama, mis. `admin@hutankertas.id` |
| `ADMIN_PASSWORD` | password sementara kuat (min. 8, huruf + angka). Wajib diganti saat login pertama. |
| `NEXT_TELEMETRY_DISABLED` | `1` |
| `CRON_TOKEN` | *(opsional)* string acak ≥16 karakter, untuk langkah 7 |

> **Jangan** isi `SEED_DEMO`, `DEMO_PASSWORD`, atau `DEMO_PIN` di produksi. Kalaupun terisi, aplikasi mengabaikannya (data demo tidak pernah masuk ke data asli).

5. Deploy, lalu buka `https://<url-sementara-hostinger>/healthz`. Harus terlihat `"db":"ok"`.
   - `belum diatur` → environment variable database belum terisi.
   - `error: …` → nama, user, atau password database salah.

## 3. Domain Hutan Kertas + SSL

1. hPanel → website HK-RIS → **Domains → Connect domain / Add subdomain** → `absen.<domain-hutan-kertas>`.
2. Atur DNS-nya:
   - **Domain dikelola di Hostinger:** subdomain dan DNS dibuat otomatis.
   - **Domain di registrar lain:** di panel registrar, tambahkan record yang diminta hPanel. Biasanya `A absen → <IP server Hostinger>` atau `CNAME absen → <target dari hPanel>`. Tunggu propagasi (menit sampai beberapa jam).
3. hPanel → **Security → SSL** → pasang SSL gratis (Let's Encrypt) untuk subdomain itu, lalu aktifkan **Force HTTPS**.
4. Cek di HP: `https://absen.<domain>` harus tampil dengan gembok, tanpa peringatan.

## 4. Login pertama Admin HR

1. Buka `https://absen.<domain>/login` → masuk dengan `ADMIN_LOGIN` dan `ADMIN_PASSWORD` → buat password baru.
2. Setelah berhasil, **hapus `ADMIN_PASSWORD` dari environment variables** di hPanel. Akun sudah ada; variabel itu hanya dipakai saat akun belum ada.

## 5. Pengaturan lokasi & privasi

Buka menu **Lokasi & privasi**:
- Titik bawaan adalah pin Google Maps Hutan Kertas (`-6.3633882, 107.3316122`), radius **250 m**, foto disimpan **30 hari**.
- Isi **penanggung jawab data pribadi**: nama dan WhatsApp/email kantor. Kontak ini tampil ke karyawan di pemberitahuan privasi.
- Sebelum dipakai resmi, minta HR atau penasihat hukum meninjau teks pemberitahuan di `/privasi`. Kalau teksnya berubah, naikkan `CONSENT_VERSION` di `src/lib/types.ts`.

## 6. Isi data asli (template Excel)

1. Menu **Karyawan → Impor dari template Excel → Unduh Template-Data-HK-RIS.xlsx**.
2. Isi sheet-sheet berikut:
   - **Shift**: jam kerja asli.
   - **Karyawan**: NIK internal (bukan NIK KTP), nama, jabatan, mulai kerja, shift bawaan, dan libur mingguan (kosong = Selasa).
   - **Akun HR**: NIK karyawan yang diberi akses HR + username loginnya.
   - **Pengaturan**: kontak penanggung jawab data.
3. Unggah file di halaman yang sama.
   - Seluruh file diperiksa dulu. Kalau ada kesalahan, tidak ada yang tersimpan dan daftar baris yang salah ditampilkan.
   - File yang sama aman diunggah ulang; data yang sudah ada dilewati.
4. **Cetak "Lembar PIN / password sementara"**. Lembar ini hanya muncul sekali.
   - Bagikan langsung ke orangnya, jangan lewat grup chat.
   - Kalau ada yang hilang, gunakan Karyawan → Reset PIN.
5. Hapus salinan file Excel dari laptop atau folder bersama setelah impor, karena isinya data pribadi.

## 7. Uji di lokasi sebelum hari pertama

1. Ajak 1–2 karyawan ke Hutan Kertas. Minta mereka buka `https://absen.<domain>` di Chrome (Android) atau Safari (iPhone), lalu **Tambahkan ke Layar Utama**.
2. Login pertama berjalan begini: ganti PIN → setujui privasi → absen. Izinkan **Lokasi** dan **Kamera** saat diminta.
3. Cek tampilan status:
   - "Di area" seharusnya muncul di seluruh bagian kawasan.
   - Kalau sudut area gagal, naikkan radius di Pengaturan.
   - "Kurang akurat" biasanya hilang di tempat terbuka. Bisa juga mengaktifkan GPS mode akurasi tinggi.
4. HR membuka **Data absensi → Detail** untuk memeriksa foto, jarak, dan jam.

## 8. Operasional

- **Pembersihan foto** berjalan otomatis maksimal sekali sehari saat aplikasi dipakai. Opsional, cron di hPanel → Advanced → Cron Jobs (harian):
  `curl -s -X POST -H "Authorization: Bearer <CRON_TOKEN>" https://absen.<domain>/api/cron/purge`
- **Backup**: aktifkan backup otomatis Hostinger. Sebagai tambahan, ekspor database bulanan lewat phpMyAdmin dan simpan di tempat terbatas.
- **Update aplikasi**: push ke `main` → Hostinger build & deploy ulang. Migrasi database berjalan otomatis.
- **Laporan bulanan**: menu Laporan bulanan → CSV rekap/harian atau Cetak.

## Masalah umum

| Gejala | Penyebab / solusi |
|---|---|
| Kamera/lokasi tidak diminta, muncul peringatan "tanpa HTTPS" | SSL belum aktif atau dibuka lewat `http://`. Aktifkan Force HTTPS. |
| "Izin lokasi ditolak" | Di HP: Pengaturan browser → Situs → izinkan Lokasi & Kamera untuk domain ini. |
| Build gagal `os error 11` / 503 | Batas thread Hostinger. Repo sudah memakai `experimental.cpus: 1`; deploy ulang. |
| Build pertama gagal `SecurityFatalError` | Pastikan `next` tetap di 16.4.6 atau lebih baru, lalu deploy ulang. |
| `/healthz` → `db: error` | Periksa `DB_*`. Host harus `127.0.0.1`. |
| Karyawan lupa PIN / terkunci | HR → Karyawan → Reset PIN. Kunci otomatis lepas setelah 15 menit. |
