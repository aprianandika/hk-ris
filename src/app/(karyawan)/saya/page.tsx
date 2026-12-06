import Link from 'next/link';
import { karyawanByUser, listShifts, sudahSetuju } from '@/lib/db/repo';
import { requireKaryawan } from '@/lib/session';
import { CONSENT_VERSION } from '@/lib/types';
import { HARI_LIBUR_LABEL } from '@/lib/format';
import { longDate, wibDate } from '@/lib/hadir/waktu';
import { Icon } from '@/components/nav-icons';
import { logout } from '../../actions/session';

export const metadata = { title: 'Saya' };

export default async function SayaPage() {
  const user = await requireKaryawan();
  const [emp, shifts, setuju] = await Promise.all([karyawanByUser(user.id), listShifts(), sudahSetuju(user.id, CONSENT_VERSION)]);
  const shift = emp?.shiftBawaanId ? shifts.find((s) => s.id === emp.shiftBawaanId) : undefined;
  return (
    <>
      <div className="card">
        <div className="row" style={{ gap: 12 }}>
          <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{user.name}</strong>
            <div className="small muted">{user.title}</div>
          </div>
        </div>
        {emp ? (
          <dl className="dl small" style={{ marginTop: 14 }}>
            <dt>NIK</dt>
            <dd className="mono">{emp.nik}</dd>
            <dt>Mulai kerja</dt>
            <dd>{longDate(emp.tglMasuk)}</dd>
            <dt>Shift bawaan</dt>
            <dd>{shift ? `${shift.nama} ${shift.mulai}–${shift.selesai}` : 'Belum diatur HR'}</dd>
            <dt>Libur mingguan</dt>
            <dd>{HARI_LIBUR_LABEL(emp.hariLibur)}</dd>
          </dl>
        ) : null}
      </div>

      <div className="card stack" style={{ gap: 10 }}>
        <Link href="/akun/password" className="row">
          <Icon name="key" className="small-icon" /> Ganti PIN
        </Link>
        <Link href="/privasi" className="row">
          <Icon name="shield" className="small-icon" /> Pemberitahuan privasi
        </Link>
        <div className="small muted">
          {setuju ? `Anda menyetujui pemberitahuan privasi pada ${longDate(wibDate(setuju))}.` : null} Untuk menarik persetujuan, meminta salinan atau
          penghapusan foto, hubungi HR.
        </div>
      </div>

      <form action={logout}>
        <button type="submit" className="btn block danger">
          <Icon name="logout" className="small-icon" /> Keluar
        </button>
      </form>
    </>
  );
}
