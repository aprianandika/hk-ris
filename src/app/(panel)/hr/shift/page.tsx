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
        lead="Shift terbaca otomatis dari jam absen, mulai 1 jam sebelum sampai 1 jam sesudah jam mulai. Lewat toleransi dihitung telat. Long shift berlaku bila karyawan lanjut ke shift berikutnya dan pulang paling cepat 1 jam sebelum shift itu selesai."
      />
      <div className="stack">
        {shifts.map((s) => (
          <div className="card" key={s.id}>
            <div className="row" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0 }}>{s.nama}</h2>
              {s.aktif ? null : <Badge>Nonaktif</Badge>}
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
