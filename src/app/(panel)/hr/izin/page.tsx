import { hapusIzin } from '@/app/actions/hr';
import { izinAntara, listKaryawan } from '@/lib/db/repo';
import { addDays, HARI_PENDEK, now, shortDate, weekday, wibDate } from '@/lib/hadir/waktu';
import { requirePermission } from '@/lib/session';
import { IzinForm, MiniAction } from '@/components/hr-forms';
import { Badge, PageHead } from '@/components/ui';

export const metadata = { title: 'Izin, sakit, cuti' };

export default async function IzinPage() {
  await requirePermission('hr.lihat');
  const hariIni = wibDate(now());
  const [karyawan, izin] = await Promise.all([listKaryawan({ termasukNonaktif: true }), izinAntara(addDays(hariIni, -60), addDays(hariIni, 60))]);
  const nama = new Map(karyawan.map((k) => [k.id, k.nama]));
  return (
    <>
      <PageHead
        crumbs="HR · Kehadiran"
        title="Izin, sakit, cuti"
        lead="Hari yang dicatat di sini tidak dihitung sebagai tanpa keterangan, dan tidak mengurangi persentase kehadiran."
      />
      <div className="stack">
        <div className="card">
          <h2>Catat</h2>
          <IzinForm karyawan={karyawan.filter((k) => k.aktif).map((k) => ({ id: k.id, nama: k.nama }))} hariIni={hariIni} />
        </div>
        <div className="card">
          <h2>60 hari terakhir dan mendatang</h2>
          <div className="table-wrap">
            <table className="table tumpuk">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Karyawan</th>
                  <th>Jenis</th>
                  <th>Catatan</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {izin.map((i) => (
                  <tr key={i.id}>
                    <td className="nowrap small t-info">
                      {HARI_PENDEK[weekday(i.tanggal)]}, {shortDate(i.tanggal)} {i.tanggal.slice(0, 4)}
                    </td>
                    <td className="t-nama">{nama.get(i.karyawanId) ?? `#${i.karyawanId}`}</td>
                    <td className="t-status">
                      <Badge tone="info">{i.jenis[0]!.toUpperCase() + i.jenis.slice(1)}</Badge>
                    </td>
                    <td className="small muted t-info">{i.catatan ?? ''}</td>
                    <td className="right t-aksi">
                      <MiniAction action={hapusIzin} fields={{ id: i.id }} label="Hapus" tone="danger" confirm="Hapus catatan ini?" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {izin.length === 0 ? <div className="empty">Belum ada catatan.</div> : null}
        </div>
      </div>
    </>
  );
}
