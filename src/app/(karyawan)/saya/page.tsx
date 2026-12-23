import Link from 'next/link';
import { karyawanByUser, listShifts, sudahSetuju } from '@/lib/db/repo';
import { requireKaryawan } from '@/lib/session';
import { CONSENT_VERSION } from '@/lib/types';
import { HARI_LIBUR_LABEL } from '@/lib/format';
import { longDate, wibDate } from '@/lib/hadir/waktu';
import { Avatar } from '@/components/ui';
import { Icon } from '@/components/nav-icons';
import { logout } from '../../actions/session';

export const metadata = { title: 'Saya' };

export default async function SayaPage() {
  const user = await requireKaryawan();
  const [emp, shifts, setuju] = await Promise.all([karyawanByUser(user.id), listShifts(), sudahSetuju(user.id, CONSENT_VERSION)]);
  const shift = emp?.shiftBawaanId ? shifts.find((s) => s.id === emp.shiftBawaanId) : undefined;
  return (
    <>
      <header className="kotak m-kepala pendek">
        <div className="m-orang">
          <Link href="/saya/foto" className="avatar-ubah" aria-label={emp?.foto ? 'Ganti foto profil' : 'Pasang foto profil'}>
            <Avatar nama={user.name} foto={emp?.foto} />
            <Icon name="camera" />
          </Link>
          <div>
            <strong>{user.name}</strong>
            <span className="small kabur">{user.title}</span>
          </div>
        </div>
      </header>
      <main className="m-main">
      <div className="card">
        {emp ? (
          <dl className="dl" style={{ gap: '12px 16px' }}>
            <dt>Email login</dt>
            <dd style={{ overflowWrap: 'anywhere' }}>{emp.email}</dd>
            <dt>NIK</dt>
            <dd style={{ overflowWrap: 'anywhere' }}>{emp.nik}</dd>
            <dt>Mulai kerja</dt>
            <dd>{longDate(emp.tglMasuk)}</dd>
            <dt>Shift</dt>
            <dd>{shift ? `${shift.nama} ${shift.mulai}–${shift.selesai}` : 'Otomatis, ikut jam absen'}</dd>
            <dt>Libur mingguan</dt>
            <dd>{HARI_LIBUR_LABEL(emp.hariLibur)}</dd>
          </dl>
        ) : null}
      </div>

      <div className="card">
        <nav className="daftar" aria-label="Pengaturan akun">
          <Link href="/saya/foto">
            <Icon name="camera" /> {emp?.foto ? 'Ganti' : 'Pasang'} foto profil
          </Link>
          <Link href="/akun/password">
            <Icon name="key" /> Ganti {user.role === 'karyawan' ? 'PIN' : 'password'}
          </Link>
          <Link href="/privasi">
            <Icon name="shield" /> Pemberitahuan privasi
          </Link>
        </nav>
        <div className="small muted" style={{ marginTop: 12 }}>
          {setuju ? `Anda menyetujui pemberitahuan privasi pada ${longDate(wibDate(setuju))}.` : null} Untuk menarik persetujuan, meminta salinan atau
          penghapusan foto, hubungi HR.
        </div>
      </div>

      <form action={logout}>
        <button type="submit" className="btn block danger">
          <Icon name="logout" className="small-icon" /> Keluar
        </button>
      </form>
      </main>
    </>
  );
}
