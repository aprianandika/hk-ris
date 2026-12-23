import Link from 'next/link';
import { absenAntara, listKaryawan, listShifts } from '@/lib/db/repo';
import { persen } from '@/lib/format';
import { batasPulang } from '@/lib/hadir/aturan';
import { bersihkanFoto, papanHariIni, rekapUntukBulan } from '@/lib/hadir/data';
import { addDays, longDate, monthLabel, now, wibTime } from '@/lib/hadir/waktu';
import { requirePermission } from '@/lib/session';
import { GrafikHarian, KpiHariIni, PerluDitindak, TabelHariIni } from '@/components/papan';
import { PageHead } from '@/components/ui';

export const metadata = { title: 'Hari ini' };

export default async function HrHome() {
  await requirePermission('hr.lihat');
  await bersihkanFoto().catch(() => undefined);
  const saat = now();
  const [papan, shifts] = await Promise.all([papanHariIni(), listShifts()]);
  const bulan = papan.tanggal.slice(0, 7);
  const [lalu, karyawan, rekap] = await Promise.all([absenAntara(addDays(papan.tanggal, -7), addDays(papan.tanggal, -1)), listKaryawan(), rekapUntukBulan(bulan)]);
  const nama = new Map(karyawan.map((k) => [k.id, k.nama]));
  // Seminggu terakhir; shift malam yang masih berjalan lewat tengah malam bukan lupa pulang.
  const lupa = lalu
    .filter((a) => a.masuk && !a.pulang && nama.has(a.karyawanId))
    .filter((a) => saat >= batasPulang(a.tanggal, a.shiftMulai && a.shiftSelesai ? { mulai: a.shiftMulai, selesai: a.shiftSelesai, toleransiMenit: 0 } : null, shifts))
    .map((a) => ({ karyawanId: a.karyawanId, nama: nama.get(a.karyawanId)!, tanggal: a.tanggal, masuk: a.masuk! }))
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  const terjadwal = papan.baris.filter((b) => b.jadwal && !b.izin).length;
  const masuk = papan.baris.filter((b) => b.jadwal && !b.izin && b.absen?.masuk).length;
  return (
    <>
      <PageHead
        timpa
        crumbs={`${longDate(papan.tanggal)}, ${wibTime(saat)} WIB`}
        title={terjadwal === 0 ? 'Tidak ada jadwal hari ini' : masuk === terjadwal ? `Semua sudah masuk (${masuk} orang)` : `${masuk} dari ${terjadwal} sudah masuk`}
        actions={
          <>
            <Link className="btn" href="/hr">
              Muat ulang
            </Link>
            <Link className="btn primary" href="/hr/laporan">
              Laporan bulanan
            </Link>
          </>
        }
      />
      <div className="stack">
        <KpiHariIni papan={papan} />
        <div className="dua">
          <div className="card" id="karyawan-hari-ini">
            <h2>Karyawan hari ini</h2>
            <TabelHariIni papan={papan} linkHr />
          </div>
          <div className="stack">
            <div className="card">
              <h2>Perlu ditindak</h2>
              <PerluDitindak papan={papan} lupa={lupa} />
            </div>
            <div className="card">
              <div className="spread" style={{ marginBottom: 8 }}>
                <h2 style={{ margin: 0 }}>Kehadiran {monthLabel(bulan)}</h2>
                <span className="stamp" style={{ fontSize: 20 }}>{persen(rekap.total.persenHadir)}</span>
              </div>
              <GrafikHarian rekap={rekap} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
