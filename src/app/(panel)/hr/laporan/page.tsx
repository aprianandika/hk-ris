import { rekapUntukBulan } from '@/lib/hadir/data';
import { isMonth, monthLabel, now, wibDate, wibTime, longDate } from '@/lib/hadir/waktu';
import { persen } from '@/lib/format';
import { requirePermission } from '@/lib/session';
import { GrafikHarian, PilihBulan, TabelRekap } from '@/components/papan';
import { PrintButton } from '@/components/print-button';
import { Kpi, PageHead } from '@/components/ui';

export const metadata = { title: 'Laporan bulanan' };

export default async function LaporanPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  await requirePermission('hr.lihat');
  const hariIni = wibDate(now());
  const sp = await searchParams;
  const bulan = sp.bulan && isMonth(sp.bulan) && sp.bulan <= hariIni.slice(0, 7) ? sp.bulan : hariIni.slice(0, 7);
  const rekap = await rekapUntukBulan(bulan);
  const t = rekap.total;
  const berjalan = bulan === hariIni.slice(0, 7);
  return (
    <>
      <PageHead
        crumbs="HR · Kehadiran"
        title={`Laporan kehadiran ${monthLabel(bulan)}`}
        lead={
          <>
            Hutan Kertas · {rekap.karyawan.length} karyawan · dicetak {longDate(hariIni)} {wibTime(now())} WIB
            {berjalan ? ' · bulan berjalan (dihitung s.d. hari ini)' : ''}
          </>
        }
        actions={
          <>
            <PilihBulan bulan={bulan} maks={hariIni.slice(0, 7)} href={(b) => `/hr/laporan?bulan=${b}`} />
            <a className="btn" href={`/hr/laporan/csv?bulan=${bulan}`}>
              CSV rekap
            </a>
            <a className="btn" href={`/hr/laporan/csv?bulan=${bulan}&jenis=detail`}>
              CSV harian
            </a>
            <PrintButton label="Cetak / PDF" />
          </>
        }
      />
      <div className="stack">
        <div className="grid grid-4">
          <Kpi tone="accent" value={persen(t.persenHadir)} label="Tingkat kehadiran" />
          <Kpi value={`${t.hadir}/${t.terjadwal}`} label="Hari hadir / terjadwal" />
          <Kpi tone="sun" value={t.telat} label={`Kali telat (total ${t.telatMenit} menit)`} />
          <Kpi tone={t.alpa ? 'bad' : undefined} value={t.alpa} label="Tanpa keterangan" />
        </div>
        <div className="card">
          <h2>Kehadiran per hari</h2>
          <GrafikHarian rekap={rekap} />
        </div>
        <div className="card">
          <h2>Rekap per karyawan</h2>
          <TabelRekap rekap={rekap} linkHr />
          <p className="small muted" style={{ marginTop: 10 }}>
            Terjadwal = hari dengan shift (hari lalu, atau hari ini bila sudah absen/izin). Kehadiran = hadir ÷ (terjadwal − izin/sakit/cuti). Tanpa
            ket. = terjadwal tanpa absen masuk dan tanpa izin. Lupa pulang = masuk tanpa absen pulang. Izin/sakit/cuti ditulis berurutan.
          </p>
        </div>
      </div>
    </>
  );
}
