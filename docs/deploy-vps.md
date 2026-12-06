# Deploy HK-RIS ke VPS Hostinger (Ubuntu 24.04, akun kolaborasi)

Untuk VPS milik akun Hostinger lain yang memberi akses ke kita. Kalau memakai paket hosting biasa (fitur "Node.js app" di hPanel), pakai [deploy-hostinger.md](deploy-hostinger.md).

Hasil akhirnya:

```
HP karyawan ──HTTPS──▶ Nginx (443, SSL Let's Encrypt) ──▶ HK-RIS 127.0.0.1:3440 (systemd, user hkris)
                                                              └─▶ MySQL/MariaDB: database hk_ris
```

Skrip ada di `deploy/vps/`. Semuanya dirancang **aman untuk VPS yang juga menjalankan aplikasi lain**:

| | Yang dilakukan | Yang TIDAK disentuh |
|---|---|---|
| Node.js | Node 22 terisolasi di `/opt/hk-ris/node` | Node sistem atau milik aplikasi lain |
| Nginx | Menambah satu situs `hk-ris` | Situs lain, `nginx.conf` |
| Database | Database `hk_ris` + user `hkris` di MySQL/MariaDB yang sudah ada. Kalau belum ada, MariaDB dipasang. | Database lain |
| Firewall | Tidak diubah | UFW / firewall hPanel |
| Port | Aplikasi hanya mendengarkan di `127.0.0.1:3440` (bisa diganti `--port`) | Tidak dibuka ke internet |

---

## 0. Sebelum mulai

- [ ] **Akses ke VPS.** Pilih salah satu:
  - **(disarankan)** pemilik VPS membuatkan user SSH dengan `sudo` untuk ma lord, sebaiknya dengan SSH key;
  - Account Sharing hPanel sebagai *Collaborator* → VPS → **Browser terminal**.
- [ ] **Kesepakatan dengan pemilik VPS.** Root di VPS bisa membaca database HK-RIS, termasuk foto selfie dan data karyawan. Sepakati secara tertulis bahwa data itu milik Hutan Kertas dan tidak diakses atau dipakai pihak lain (UU PDP: pemilik VPS ikut menjadi pemroses data).
- [ ] **Repo GitHub privat** berisi HK-RIS. VPS cukup diberi *deploy key* read-only, sehingga pemilik VPS tidak perlu akses ke akun GitHub ma lord.
- [ ] **Domain Hutan Kertas**: bisa mengubah DNS-nya.
- [ ] Cek RAM: build Next.js butuh ±2 GB (RAM + swap). Kalau kurang, lihat bagian "Swap" di bawah.

## 1. DNS

Tambahkan record di pengelola DNS domain Hutan Kertas: hPanel → Domains → DNS, atau di registrar lain.

| Tipe | Nama | Nilai | TTL |
|---|---|---|---|
| A | `absen` | IP publik VPS (hPanel → VPS → Overview) | 300–3600 |

Cek dari laptop: `nslookup absen.<domain>` harus menampilkan IP VPS.

## 2. Firewall (cek saja)

- Port **80 dan 443** harus terbuka. Kalau pemilik VPS sudah menjalankan situs web, biasanya sudah terbuka.
  - hPanel → VPS → **Security → Firewall**: pastikan HTTP/HTTPS diizinkan.
  - Di server: `sudo ufw status`. Kalau `active`, pastikan ada `Nginx Full` atau 80/443.
- **Jangan** mengaktifkan UFW tanpa mengizinkan SSH lebih dulu.

## 3. Pasang (sekali)

Salin `setup.sh` ke VPS, lalu jalankan. Dari laptop, di folder repo:

```bash
scp deploy/vps/setup.sh <user>@<ip-vps>:~/
ssh <user>@<ip-vps>
sudo bash ~/setup.sh --domain absen.<domain-hutan-kertas> --repo git@github.com:<akun>/hk-ris.git
```

(Lewat Browser terminal hPanel: `nano setup.sh`, tempel isi file, simpan, lalu jalankan perintah `sudo bash` di atas.)

Yang dilakukan skrip:

1. Memasang paket git, nginx, dan certbot. MariaDB hanya dipasang kalau belum ada MySQL/MariaDB.
2. Membuat user sistem `hkris`, folder `/opt/hk-ris`, dan Node 22 terisolasi (checksum diverifikasi).
3. Membuat **deploy key** dan menampilkan public key-nya. Tempel di GitHub → repo → Settings → **Deploy keys** → *Add* (jangan centang write access), lalu tekan Enter.
4. Membuat database `hk_ris`, user `hkris`, dan `/etc/hk-ris/hk-ris.env` berisi password database acak, token cron, dan password Admin HR pertama.
5. Build rilis pertama, lalu menyalakan service `hk-ris`.
6. Menambah situs Nginx dan memasang SSL Let's Encrypt (Certbot menanyakan email dan persetujuan syarat layanannya).
7. Memasang cron harian 02:30: backup database dan pembersihan foto lewat masa simpan.

Di akhir, skrip menampilkan **password Admin HR pertama satu kali saja**. Catat sekarang.

Kalau DNS belum siap, skrip melewati SSL dan memberi tahu. Setelah DNS mengarah ke VPS, jalankan:
`sudo certbot --nginx -d absen.<domain> --redirect`

Skrip aman dijalankan ulang: env, database, dan situs Nginx yang sudah ada tidak ditimpa.

## 4. Login pertama & data asli

1. Buka `https://absen.<domain>/healthz`. Harus tampil `"db":"ok"`.
2. Login `adminhr` dengan password dari langkah 3, lalu ganti password.
3. Hapus password awal dari env:
   ```bash
   sudo sed -i '/^ADMIN_PASSWORD=/d' /etc/hk-ris/hk-ris.env && sudo systemctl restart hk-ris
   ```
4. Lanjutkan **langkah 5–7 di [deploy-hostinger.md](deploy-hostinger.md)**: kontak penanggung jawab data, impor template Excel data asli, cetak lembar PIN, dan uji di lokasi. Langkah-langkah itu sama persis.

## 5. Update & rollback

```bash
# setelah push ke branch main:
sudo bash /opt/hk-ris/current/deploy/vps/deploy.sh

# kembali ke versi tertentu (commit/tag):
sudo bash /opt/hk-ris/current/deploy/vps/deploy.sh --ref <commit>
```

- Build berjalan di folder rilis baru (`/opt/hk-ris/releases/<commit>`) sementara versi lama tetap melayani.
- Setelah build, symlink `current` dipindah dan service di-restart.
- Kalau `/healthz` gagal, rilis sebelumnya **otomatis dipulihkan**.
- Tiga rilis terakhir disimpan untuk rollback cepat. Migrasi database berjalan otomatis saat start.

## 6. Backup

- Backup harian ada di `/var/backups/hk-ris/hk_ris-YYYY-MM-DD.sql.gz` (hanya root, disimpan 14 hari). Isinya data pribadi.
- Salin ke luar server secara berkala, misalnya mingguan ke penyimpanan milik Hutan Kertas:
  ```bash
  scp <user>@<ip-vps>:/var/backups/hk-ris/hk_ris-$(date +%F).sql.gz .
  ```
  (File ini milik root. Minta pemilik VPS memberi akses baca, atau salin dulu dengan `sudo cp` ke folder sendiri.)
- Restore:
  ```bash
  gunzip -c hk_ris-2027-01-31.sql.gz | sudo mariadb hk_ris && sudo systemctl restart hk-ris
  ```
- Log tugas harian ada di `/var/log/hk-ris-harian.log`.

## 7. Operasional sehari-hari

| Perlu | Perintah |
|---|---|
| Status | `systemctl status hk-ris` |
| Log aplikasi | `journalctl -u hk-ris -f` |
| Log Nginx | `/var/log/nginx/hk-ris.error.log` |
| Restart | `sudo systemctl restart hk-ris` |
| Ubah env | `sudo nano /etc/hk-ris/hk-ris.env` lalu restart |
| Perpanjangan SSL | otomatis (timer certbot); uji: `sudo certbot renew --dry-run` |

## Swap (kalau RAM < 2 GB)

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Minta izin pemilik VPS dulu, karena ini mengubah sistem.

## Masalah umum

| Gejala | Penyebab / solusi |
|---|---|
| 502 Bad Gateway | Service mati atau sedang restart: `journalctl -u hk-ris -n 80`. |
| `/healthz` → `db: error` | Periksa `DB_*` di env. Jalankan `sudo mariadb -e "SHOW GRANTS FOR 'hkris'@'localhost'"`. |
| Certbot gagal "DNS problem / unauthorized" | A record belum mengarah ke IP VPS, atau port 80 tertutup di firewall hPanel. |
| Absen/form gagal "Invalid Server Actions request" | Nginx tidak meneruskan `Host`. Gunakan `nginx-hk-ris.conf` dari repo. |
| Build berhenti (killed) | RAM habis. Tambah swap (bagian di atas). |
| Kamera/lokasi tidak diminta di HP | Belum HTTPS. Cek gembok, lalu `sudo certbot certificates`. |

## Lokasi file di server

```
/opt/hk-ris/node/          Node 22 khusus HK-RIS
/opt/hk-ris/repo/          clone git (sumber rilis)
/opt/hk-ris/releases/<sha> rilis yang sudah dibuild
/opt/hk-ris/current        → rilis aktif
/etc/hk-ris/hk-ris.env     env produksi (root:hkris 640, berisi rahasia)
/etc/systemd/system/hk-ris.service
/etc/nginx/sites-available/hk-ris
/etc/cron.d/hk-ris         backup + pembersihan foto harian
/var/backups/hk-ris/       backup database (root saja)
```
