import { papanHariIni, rekapUntukBulan } from '@/lib/hadir/data';
import { isMonth, longDate, monthLabel, now, wibDate, wibTime } from '@/lib/hadir/waktu';
import { persen } from '@/lib/format';
import { requirePermission } from '@/lib/session';
import { GrafikHarian, KpiHariIni, PilihBulan, TabelHariIni, TabelRekap } from '@/components/papan';
import { Kpi, PageHead } from '@/components/ui';

export const metadata = { title: 'Dashboard owner' };

/** Dashboard baca-saja. Owner tidak melihat foto selfie maupun koordinat (minimisasi data). */
export default async function OwnerPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  await requirePermission('owner.lihat');
  const hariIni = wibDate(now());
  const sp = await searchParams;
  const bulan = sp.bulan && isMonth(sp.bulan) && sp.bulan <= hariIni.slice(0, 7) ? sp.bulan : hariIni.slice(0, 7);
  const [papan, rekap] = await Promise.all([papanHariIni(), rekapUntukBulan(bulan)]);
  const aktif = papan.baris.length;
  const t = rekap.total;
  return (
    <>
      <PageHead crumbs="Owner" title="Karyawan Hutan Kertas" lead={`${longDate(papan.tanggal)} · ${aktif} karyawan aktif · diperbarui ${wibTime(now())} WIB`} />
      <div className="stack">
        <KpiHariIni papan={papan} />
        <div className="card">
          <h2>Hari ini</h2>
          <TabelHariIni papan={papan} />
        </div>

        <div className="card">
          <div className="spread" style={{ marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>Rekap {monthLabel(bulan)}</h2>
            <PilihBulan bulan={bulan} maks={hariIni.slice(0, 7)} href={(b) => `/owner?bulan=${b}`} />
          </div>
          <div className="grid grid-4" style={{ marginBottom: 16 }}>
            <Kpi ikon="chart" value={persen(t.persenHadir)} label="Tingkat kehadiran" />
            <Kpi ikon="masuk" value={t.hadir} label={`Hari hadir dari ${t.terjadwal} terjadwal`} />
            <Kpi ikon="clock" warna="warn" value={t.telat} label="Kali telat" />
            <Kpi ikon="user" warna="bad" tone={t.alpa ? 'bad' : undefined} value={t.alpa} label="Tanpa keterangan" />
          </div>
          <GrafikHarian rekap={rekap} />
        </div>

        <div className="card">
          <h2>Per karyawan · {monthLabel(bulan)}</h2>
          <TabelRekap rekap={rekap} />
          <p className="small muted" style={{ marginTop: 12 }}>
            Kehadiran = hari hadir ÷ (hari terjadwal − izin/sakit/cuti). Hari ini baru dihitung setelah ada absen atau izin.
          </p>
        </div>
      </div>
    </>
  );
}
