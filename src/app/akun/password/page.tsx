import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentSession, HOME } from '@/lib/session';
import { ChangePasswordForm } from '@/components/auth-forms';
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
    <main className="solo">
      <img src="/brand/hk-logo.svg" alt="Hutan Kertas" className="solo-logo" width={168} height={82} />
      <div className="card">
        <h1 style={{ fontSize: 20, marginBottom: 4 }}>Ganti {pin ? 'PIN' : 'password'}</h1>
        <p className="muted small">{user.name}</p>
        {forced ? (
          <div className="alert info" role="status" style={{ marginBottom: 12 }}>
            Ini login pertama Anda atau {pin ? 'PIN' : 'password'} baru direset HR. Buat {pin ? 'PIN' : 'password'} pribadi sebelum memakai aplikasi.
          </div>
        ) : null}
        <ChangePasswordForm forced={forced} pin={pin} />
        <div className="spread" style={{ marginTop: 14 }}>
          {forced ? <span /> : <Link href={HOME[user.role]}>Kembali</Link>}
          <form action={logout}>
            <button type="submit" className="link-button" style={{ color: 'var(--bad)', fontSize: 13 }}>
              Keluar
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
