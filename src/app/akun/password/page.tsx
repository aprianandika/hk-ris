import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentSession, HOME } from '@/lib/session';
import { ChangePasswordForm } from '@/components/auth-forms';
import { Lembar } from '@/components/lembar';
import { logout } from '../../actions/session';

export const metadata = { title: 'Ganti PIN / password' };
export const dynamic = 'force-dynamic';

/** Di luar kerangka aplikasi, supaya pengguna yang wajib ganti PIN/password tidak bisa membuka menu lain. */
export default async function ChangePasswordPage() {
  const user = await currentSession();
  if (!user) redirect('/login');
  const forced = user.mustChangePassword;
  const pin = user.role === 'karyawan';
  return (
    <Lembar judul={`Ganti ${pin ? 'PIN' : 'password'}`}>
        <p className="muted small">{user.name}</p>
        {forced ? (
          <div className="alert info" role="status" style={{ marginBottom: 12 }}>
            Ini login pertama Anda atau {pin ? 'PIN' : 'password'} baru direset HR. Buat {pin ? 'PIN' : 'password'} pribadi sebelum memakai aplikasi.
          </div>
        ) : null}
        <ChangePasswordForm forced={forced} pin={pin} />
        <div className="spread" style={{ marginTop: 16, justifyContent: forced ? 'center' : undefined }}>
          {forced ? null : <Link href={HOME[user.role]}>Kembali</Link>}
          <form action={logout}>
            <button type="submit" className="link-button" style={{ color: 'var(--bad)', fontSize: 14, fontWeight: 600, minHeight: 44, padding: '0 12px' }}>
              Keluar
            </button>
          </form>
        </div>
    </Lembar>
  );
}
