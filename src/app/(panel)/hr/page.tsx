import Link from 'next/link';
import { papanHariIni, bersihkanFoto } from '@/lib/hadir/data';
import { longDate, now, wibTime } from '@/lib/hadir/waktu';
import { requirePermission } from '@/lib/session';
import { KpiHariIni, TabelHariIni } from '@/components/papan';
import { PageHead } from '@/components/ui';

export const metadata = { title: 'Hari ini' };

export default async function HrHome() {
  await requirePermission('hr.lihat');
  await bersihkanFoto().catch(() => undefined);
  const papan = await papanHariIni();
  return (
    <>
      <PageHead
        crumbs="HR · Kehadiran"
        title="Kehadiran hari ini"
        lead={`${longDate(papan.tanggal)} · diperbarui ${wibTime(now())} WIB`}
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
        <div className="card">
          <h2>Semua karyawan</h2>
          <TabelHariIni papan={papan} linkHr />
        </div>
      </div>
    </>
  );
}
