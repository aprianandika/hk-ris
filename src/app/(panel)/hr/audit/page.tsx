import { daftarAudit } from '@/lib/db/repo';
import { AKSI_LABEL } from '@/lib/format';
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
          <table className="table tumpuk">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Oleh</th>
                <th>Aksi</th>
                <th>Untuk</th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="nowrap small t-status">
                    {shortDate(wibDate(r.saat))} {wibTime(r.saat)}
                  </td>
                  <td className="small t-info">{r.userNama ?? 'Sistem'}</td>
                  <td className="t-nama" title={r.aksi}>{AKSI_LABEL[r.aksi] ?? r.aksi}</td>
                  <td className="small t-info">{r.target === '-' ? '' : r.target}</td>
                  <td className="small muted t-info">{r.detail && !/^[0-9a-f]{32}$/.test(r.detail) ? r.detail : ''}</td>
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
