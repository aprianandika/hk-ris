import { daftarAudit } from '@/lib/db/repo';
import { shortDate, wibDate, wibTime } from '@/lib/hadir/waktu';
import { requirePermission } from '@/lib/session';
import { PageHead } from '@/components/ui';

export const metadata = { title: 'Log audit' };

export default async function AuditPage() {
  await requirePermission('hr.lihat');
  const rows = await daftarAudit(300);
  return (
    <>
      <PageHead
        crumbs="HR · Pengaturan"
        title="Log audit"
        lead="300 aktivitas terakhir: siapa membuka foto selfie, mengoreksi absensi, mengubah data atau pengaturan. Log tidak bisa diubah dari aplikasi."
      />
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Oleh</th>
                <th>Aksi</th>
                <th>Target</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap small">
                    {shortDate(wibDate(r.saat))} {wibTime(r.saat)}
                  </td>
                  <td className="small">{r.userNama ?? 'Sistem'}</td>
                  <td className="mono">{r.aksi}</td>
                  <td className="small">{r.target}</td>
                  <td className="small muted">{r.detail ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 ? <div className="empty">Belum ada aktivitas.</div> : null}
      </div>
    </>
  );
}
