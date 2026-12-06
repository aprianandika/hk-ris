import { listShifts } from '@/lib/db/repo';
import { requirePermission } from '@/lib/session';
import { ShiftForm } from '@/components/hr-forms';
import { Badge, PageHead } from '@/components/ui';

export const metadata = { title: 'Shift' };

export default async function ShiftPage() {
  await requirePermission('hr.lihat');
  const shifts = await listShifts();
  return (
    <>
      <PageHead
        crumbs="HR · Data"
        title="Shift"
        lead="Jam kerja yang bisa dipasang ke karyawan. Absen masuk dibuka 2 jam sebelum mulai; lewat toleransi dihitung telat. Shift yang melewati tengah malam didukung."
      />
      <div className="stack">
        {shifts.map((s) => (
          <div className="card" key={s.id}>
            <div className="row" style={{ marginBottom: 10 }}>
              <h2 style={{ margin: 0 }}>{s.nama}</h2>
              <Badge tone={s.aktif ? 'good' : 'neutral'}>{s.aktif ? 'Aktif' : 'Nonaktif'}</Badge>
            </div>
            <ShiftForm awal={s} />
          </div>
        ))}
        <div className="card">
          <h2>Tambah shift</h2>
          <ShiftForm />
        </div>
      </div>
    </>
  );
}
