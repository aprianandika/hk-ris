# Catatan privasi HK-RIS (untuk HR / pengelola)

Dokumen ini **bukan nasihat hukum**. Isinya ringkasan bagaimana aplikasi dirancang mengikuti prinsip UU No. 27/2022 tentang Pelindungan Data Pribadi (PDP) dan UU ITE Pasal 26, yang mewajibkan penggunaan data pribadi lewat media elektronik atas persetujuan orangnya. Tinjau bersama penasihat hukum sebelum aplikasi dipakai resmi.

| Prinsip | Penerapan di aplikasi |
|---|---|
| Dasar pemrosesan & persetujuan | Persetujuan eksplisit (centang) saat login pertama. Versinya dicatat di tabel `consents` dan teksnya ada di `/privasi`. Karyawan yang menolak diarahkan ke HR untuk cara absen lain. |
| Tujuan terbatas | Hanya administrasi kehadiran. Data tidak dipakai untuk penilaian otomatis, promosi, atau dijual. |
| Minimisasi | Lokasi diambil hanya saat tombol absen ditekan, tanpa pelacakan latar belakang. Owner melihat jam dan status saja, tanpa foto dan koordinat. |
| Data spesifik (biometrik) | **Tidak diproses.** Tidak ada face recognition atau template wajah. Selfie hanya foto bukti yang dilihat manusia (HR). |
| Pembatasan akses | Foto hanya bisa dibuka HR atau karyawan pemiliknya (route `/api/foto/[id]`, `Cache-Control: no-store`). Halaman tanpa izin menjawab 404. |
| Akuntabilitas | Log audit mencatat setiap akses foto, koreksi absensi, perubahan karyawan/jadwal/pengaturan, unduh laporan, dan persetujuan privasi. |
| Retensi | Foto dihapus otomatis setelah 30 hari (bisa diatur 7–365 hari). Pembersihan berjalan saat aplikasi dipakai (maksimal sekali sehari), lewat `/api/cron/purge`, atau tombol di Pengaturan. |
| Keamanan | PIN/password di-hash dengan scrypt. Sesi berupa token acak yang hanya disimpan hash-nya. Akun terkunci 15 menit setelah 5 kali gagal login. Wajib HTTPS. |
| Hak subjek data | Karyawan bisa melihat riwayat sendiri dan foto miliknya. Untuk koreksi, salinan, atau penghapusan foto lebih awal, karyawan menghubungi kontak penanggung jawab di Pengaturan. |

## Yang masih perlu dilakukan pengelola
1. Isi **kontak penanggung jawab data** di Pengaturan, dengan nama dan WhatsApp/email kantor.
2. Minta penasihat hukum atau HR meninjau teks di `src/components/privasi-teks.tsx`. Kalau teksnya berubah, naikkan `CONSENT_VERSION` di `src/lib/types.ts` supaya semua karyawan menyetujui ulang.
3. Siapkan prosedur absen alternatif (mis. dicatat HR lewat menu Koreksi) untuk karyawan yang tidak bersedia memakai lokasi/foto.
