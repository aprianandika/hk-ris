# Deploy HK-RIS ke server Docker bersama (VPS Hutan Kertas / Yuka / Umrafy / Singgah)

Ini jalur yang **dipakai untuk produksi** `absen.hutankertas.id` (VPS 187.52.121.154, dipakai bersama HK-POS). Hasil pengecekan server pada 2026-12-06:

```
Internet :80/:443 ─▶ yuka-proxy (nginx:stable-alpine, compose yuka-post-backend)
                       include /etc/nginx/edge-sites/*  ◀─ /var/www/edge-sites (host)
                       SSL: /etc/letsencrypt (HK-RIS: certbot webroot, proxy tidak dihentikan)
                     ─▶ hutankertas-web, HK-POS, hk-ris-app
```

Yang ditambahkan HK-RIS. Tidak ada konfigurasi milik aplikasi lain yang diubah.

| | |
|---|---|
| `/opt/hk-ris/src` | clone repo (deploy key read-only di `/root/.ssh/hk-ris_deploy`) |
| `/opt/hk-ris/deploy/hk-ris.env` | rahasia: password DB, admin awal, token cron (root 600) |
| container `hk-ris-app` | aplikasi, tanpa port publik, network `hk-ris_internal` + `yuka-post-backend_default` |
| container `hk-ris-db` | MariaDB 11.4 khusus HK-RIS, hanya di `hk-ris_internal`, volume `hk-ris_db` |
| `/var/www/edge-sites/absen.hutankertas.id.conf` | situs di proxy; upstream di-resolve saat request, jadi proxy tetap bisa start walau HK-RIS mati |
| `/etc/letsencrypt/live/absen.hutankertas.id` | sertifikat; diperpanjang otomatis tanpa menghentikan proxy |
| `/etc/cron.d/hk-ris` + `/var/backups/hk-ris` | backup DB harian 02:30 (14 hari) + pembersihan foto |

## Pasang (sekali, di Browser terminal hPanel = root)

1. Deploy key:
   ```bash
   mkdir -p /root/.ssh && chmod 700 /root/.ssh
   ssh-keygen -t ed25519 -N "" -C "hk-ris-vps" -f /root/.ssh/hk-ris_deploy && cat /root/.ssh/hk-ris_deploy.pub
   ```
   Tempel public key di GitHub → `aprianandika/hk-ris` → Settings → Deploy keys → Add (read-only).
2. Clone & pasang:
   ```bash
   ssh-keyscan -t ed25519 github.com >> /root/.ssh/known_hosts
   GIT_SSH_COMMAND="ssh -i /root/.ssh/hk-ris_deploy -o IdentitiesOnly=yes" git clone git@github.com:aprianandika/hk-ris.git /opt/hk-ris/src
   bash /opt/hk-ris/src/deploy/docker/pasang.sh --domain absen.hutankertas.id --admin nama@hutankertas.id
   ```
3. Sertifikat dibuat lewat proxy yang sedang jalan. Situs lain, termasuk POS, tidak berhenti.
4. Catat password Superadmin yang ditampilkan sekali di akhir. Setelah login dan ganti password:
   ```bash
   sed -i '/^ADMIN_PASSWORD=/d' /opt/hk-ris/deploy/hk-ris.env && bash /opt/hk-ris/src/deploy/docker/perbarui.sh
   ```

5. Sebagai Superadmin, impor data karyawan, lalu beri akses HR lewat menu **Akun HR** atau sheet *Akun HR* di template (hanya diproses kalau Superadmin yang mengunggah).

Tanpa deploy key: kirim commit dari laptop dengan `git bundle create hk-ris.bundle main`, salin ke server, lalu `git -C /opt/hk-ris/src fetch <bundle> main:refs/remotes/origin/main` dan jalankan `perbarui.sh`.

## Sehari-hari

| Perlu | Perintah |
|---|---|
| Update ke versi terbaru `main` | `bash /opt/hk-ris/src/deploy/docker/perbarui.sh` |
| Kembali ke versi tertentu | `bash /opt/hk-ris/src/deploy/docker/perbarui.sh <commit>` |
| Status / log | `docker ps --filter name=hk-ris` · `docker logs -f hk-ris-app` |
| Backup manual | `bash /opt/hk-ris/src/deploy/docker/harian.sh` |
| Restore | `gunzip -c /var/backups/hk-ris/hk_ris-YYYY-MM-DD.sql.gz \| docker exec -i -e MYSQL_PWD=<DB_PASSWORD> hk-ris-db mariadb -u hkris hk_ris` |
| Lepas dari proxy | `mv /var/www/edge-sites/absen.hutankertas.id.conf{,.off} && docker exec yuka-proxy nginx -s reload` |

Setelah online, lanjutkan pengisian data asli (template Excel), kontak penanggung jawab data, dan uji di lokasi, seperti di [deploy-hostinger.md](deploy-hostinger.md) langkah 5–7.
