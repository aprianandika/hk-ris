import Link from 'next/link';
import { absenAntara, absenHari, absenTerbuka, getPengaturan, izinAntara, karyawanByUser, listShifts, pengecualianAntara, ujiLokasiSampai } from '@/lib/db/repo';
import { batasPulang, deteksiShift, rencanaShift, shiftEfektif } from '@/lib/hadir/aturan';
import { rekapUntukBulan } from '@/lib/hadir/data';
import { ringkasHari } from '@/lib/hadir/harian';
import { addDays, BULAN, durasi, longDate, mondayOf, now, wibDate, wibTime, wibToUtc } from '@/lib/hadir/waktu';
import { requireKaryawan } from '@/lib/session';
import { JamServer } from '@/components/jam-server';
import { AbsenPanel } from '@/components/absen-panel';
import { KemajuanShift } from '@/components/kemajuan-shift';
import { Kalender } from '@/components/kalender';
import { Icon, type NavIcon } from '@/components/nav-icons';
import { Avatar, Badge } from '@/components/ui';

export const metadata = { title: 'Absen' };

export default async function AbsenPage() {
  const user = await requireKaryawan();
  const emp = await karyawanByUser(user.id);
  if (!emp || !emp.aktif) {
    return (
      <>
        <header className="kotak m-kepala">
          <h1>Absen</h1>
        </header>
        <main className="m-main">
          <div className="alert warn" role="alert">
            Akun Anda belum terhubung ke data karyawan aktif. Hubungi HR.
          </div>
        </main>
      </>
    );
  }
  const saat = now();
  const tanggal = wibDate(saat);
  const senin = mondayOf(tanggal);
  const minggu = Array.from({ length: 7 }, (_, i) => addDays(senin, i));
  const [p, shifts, ex, hariIni, terakhir, izinMinggu, uji, absenMinggu, rekap] = await Promise.all([
    getPengaturan(),
    listShifts(),
    pengecualianAntara(senin, minggu[6]!),
    absenHari(emp.id, tanggal),
    absenTerbuka(emp.id, new Date(saat.getTime() - 26 * 3_600_000)),
    izinAntara(senin, minggu[6]!, emp.id),
    ujiLokasiSampai(saat),
    absenAntara(senin, minggu[6]!, emp.id),
    rekapUntukBulan(tanggal.slice(0, 7), emp.id),
  ]);
  const shiftById = new Map(shifts.map((s) => [s.id, s]));
  const jadwalPada = (t: string) => shiftEfektif(emp, t, ex.get(emp.id), shiftById);
  const jadwal = jadwalPada(tanggal);
  const izin = izinMinggu.find((i) => i.tanggal === tanggal);
  const rekapSaya = rekap.perKaryawan.get(emp.id);
  const kalender = minggu.map((t) => {
    if (t > tanggal || t < emp.tglMasuk) return { tanggal: t };
    return { tanggal: t, ...ringkasHari({ tanggal: t, hariIni: tanggal, absen: absenMinggu.find((a) => a.tanggal === t), izin: izinMinggu.find((i) => i.tanggal === t), jadwal: jadwalPada(t) }) };
  });
  const deteksi = jadwal ? deteksiShift(tanggal, shifts, saat, rencanaShift(jadwal)) : null;
  // Lupa absen pulang: begitu absen masuk hari ini dibuka, catatan kemarin tidak menghalangi lagi.
  const snap = terakhir?.shiftMulai && terakhir.shiftSelesai ? { mulai: terakhir.shiftMulai, selesai: terakhir.shiftSelesai, toleransiMenit: 0 } : null;
  const lupaPulang = Boolean(terakhir && saat >= batasPulang(terakhir.tanggal, snap, shifts));
  const terbuka = lupaPulang ? undefined : terakhir;
  const tercatat = terbuka ?? (hariIni?.masuk ? hariIni : undefined);
  const [judul, jam] = tercatat
    ? tercatat.shiftNama
      ? [`Shift ${tercatat.shiftNama}`, `${tercatat.shiftMulai}–${tercatat.shiftSelesai}`]
      : ['Lembur (hari libur)', '']
    : !deteksi
      ? ['Hari ini jadwal Anda libur', '']
      : deteksi.ok
        ? [`Shift ${deteksi.shift.nama}`, `${deteksi.shift.mulai}–${deteksi.shift.selesai}`]
        : deteksi.alasan === 'belum'
          ? [`Shift ${deteksi.shift.nama}`, `Absen dibuka ${wibTime(deteksi.bukaPukul)}`]
          : ['Semua shift hari ini sudah selesai', ''];
  const selesai = !terbuka && hariIni?.masuk && hariIni.pulang;
  const jenis: 'masuk' | 'pulang' = terbuka ? 'pulang' : 'masuk';

  // Cahaya di kepala halaman mengikuti jam kerja: pagi, siang, sore, malam.
  const jamKini = Number(wibTime(saat).slice(0, 2));
  const cahaya = jamKini >= 5 && jamKini < 10 ? 'pagi' : jamKini >= 10 && jamKini < 15 ? 'siang' : jamKini >= 15 && jamKini < 18 ? 'sore' : 'malam';
  const akhirShift =
    terbuka?.shiftMulai && terbuka.shiftSelesai
      ? wibToUtc(terbuka.shiftSelesai <= terbuka.shiftMulai ? addDays(terbuka.tanggal, 1) : terbuka.tanggal, terbuka.shiftSelesai).getTime()
      : null;

  const kartu = (
    <>
      <div className="jadwal">
        <strong>{judul}</strong>
        <span className="small muted num">{jam}</span>
      </div>
      <dl className="punch">
        <div>
          <span className="ubin good">
            <Icon name="masuk" />
          </span>
          <div>
            <dt>Masuk</dt>
            <dd className={tercatat?.masuk ? undefined : 'kosong'}>{tercatat?.masuk ? wibTime(tercatat.masuk) : 'Belum'}</dd>
          </div>
        </div>
        <div>
          <span className="ubin warn">
            <Icon name="keluar" />
          </span>
          <div>
            <dt>Pulang</dt>
            <dd className={tercatat?.pulang ? undefined : 'kosong'}>{tercatat?.pulang ? wibTime(tercatat.pulang) : 'Belum'}</dd>
          </div>
        </div>
      </dl>
      {terbuka?.masuk ? <KemajuanShift serverNow={saat.getTime()} masuk={terbuka.masuk.getTime()} selesai={akhirShift} /> : null}
      {tercatat?.statusMasuk === 'telat' || tercatat?.statusPulang === 'long' ? (
        <div className="row" style={{ marginTop: 12 }}>
          {tercatat.statusMasuk === 'telat' ? <Badge tone="warn">Telat {durasi(tercatat.telatMenit)}</Badge> : null}
          {tercatat.statusPulang === 'long' ? <Badge tone="info">Long shift</Badge> : null}
        </div>
      ) : null}
    </>
  );
  const menu: Array<[string, NavIcon, string, string]> = [
    ['/riwayat', 'calendar', 'good', 'Riwayat'],
    ['/saya', 'user', 'info', 'Profil'],
    ['/akun/password', 'key', 'warn', user.role === 'karyawan' ? 'Ganti PIN' : 'Ganti password'],
    ['/privasi', 'shield', 'accent', 'Privasi'],
  ];

  return (
    <>
      <header className={`kotak m-kepala ${cahaya}`}>
        <div className="spread" style={{ flexWrap: 'nowrap' }}>
          <div className="m-orang">
            <Link href="/saya/foto" aria-label="Foto profil">
              <Avatar nama={user.name} foto={emp.foto} />
            </Link>
            <div>
              <strong>{user.name}</strong>
              <span className="small kabur">{user.title}</span>
            </div>
          </div>
          <img src="/brand/hk-logo-white.svg" alt="Hutan Kertas" width={92} height={45} />
        </div>
        <div style={{ marginTop: 20 }}>
          <div className="small kabur">{longDate(tanggal)}</div>
          <JamServer serverNow={saat.getTime()} />
        </div>
      </header>
      <main className="m-main">
        {selesai ? (
          <div className="card">
            {kartu}
            <div className="lokasi in">
              <Icon name="cek" />
              <strong>Absen hari ini lengkap</strong>
              <span className="muted">{durasi(Math.round((hariIni!.pulang!.getTime() - hariIni!.masuk!.getTime()) / 60_000))}</span>
            </div>
          </div>
        ) : (
          <AbsenPanel
            jenis={jenis}
            uji={Boolean(uji)}
            lokasi={{ nama: p.lokasi.nama, latE6: p.lokasi.latE6, lngE6: p.lokasi.lngE6, radiusM: p.lokasi.radiusM, akurasiMaksM: p.lokasi.akurasiMaksM }}
          >
            {kartu}
          </AbsenPanel>
        )}

        {uji && !selesai ? (
          <div className="alert warn" role="status">
            <strong>Mode uji menyala:</strong> lokasi tidak dicek, absen ini ditandai sebagai uji.
          </div>
        ) : null}
        {izin ? (
          <div className="alert info" role="status">
            Hari ini tercatat <strong>{izin.jenis}</strong>
            {izin.catatan ? ` (${izin.catatan})` : ''}. Tidak perlu absen kecuali Anda tetap bekerja.
          </div>
        ) : null}
        {lupaPulang ? (
          <div className="alert warn" role="status">
            Absen pulang {longDate(terakhir!.tanggal)} belum tercatat. Minta HR mengisinya; Anda tetap bisa absen masuk sekarang.
          </div>
        ) : null}
        {!jadwal && !terbuka && !selesai ? (
          <div className="alert info" role="status">
            Bila tetap masuk kerja hari ini, absen dihitung lembur.
          </div>
        ) : null}

        <nav className="card menu" aria-label="Pintasan">
          {menu.map(([href, ikon, tone, label]) => (
            <Link key={href} href={href}>
              <span className={`ubin ${tone}`}>
                <Icon name={ikon} />
              </span>
              {label}
            </Link>
          ))}
        </nav>

        <section className="card">
          <div className="spread" style={{ marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>Minggu ini</h2>
            <Link href="/riwayat" className="small">
              Lihat riwayat
            </Link>
          </div>
          <Kalender sel={kalender} hariIni={tanggal} />
          {rekapSaya ? (
            <div className="angka3">
              <div>
                <b>{rekapSaya.hadir}</b>
                <span className="small muted">Hadir {BULAN[Number(tanggal.slice(5, 7)) - 1]}</span>
              </div>
              <div>
                <b>{rekapSaya.telat}</b>
                <span className="small muted">Kali telat</span>
              </div>
              <div>
                <b>{Math.floor(rekapSaya.menitKerja / 60)} j</b>
                <span className="small muted">Jam kerja</span>
              </div>
            </div>
          ) : null}
        </section>
      </main>
    </>
  );
}
