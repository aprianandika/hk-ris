import { redirect } from 'next/navigation';
import { getPengaturan, sudahSetuju } from '@/lib/db/repo';
import { currentSession, HOME } from '@/lib/session';
import { CONSENT_VERSION } from '@/lib/types';
import { ConsentForm } from '@/components/auth-forms';
import { PrivasiTeks } from '@/components/privasi-teks';
import { logout } from '../actions/session';

export const metadata = { title: 'Persetujuan privasi' };
export const dynamic = 'force-dynamic';

export default async function PersetujuanPage() {
  const user = await currentSession();
  if (!user) redirect('/login');
  if (user.mustChangePassword) redirect('/akun/password');
  if (user.role !== 'karyawan' || (await sudahSetuju(user.id, CONSENT_VERSION))) redirect(HOME[user.role]);
  const p = await getPengaturan();
  return (
    <main className="solo" style={{ maxWidth: 560 }}>
      <img src="/brand/hk-logo.svg" alt="Hutan Kertas" className="solo-logo" width={168} height={82} />
      <div className="card">
        <h1 style={{ fontSize: 20, marginBottom: 4 }}>Sebelum mulai absen</h1>
        <p className="muted small">Halo {user.name}. Baca pemberitahuan ini sampai selesai, ya.</p>
        <PrivasiTeks p={p} />
        <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '16px 0' }} />
        <ConsentForm />
        <form action={logout} style={{ marginTop: 12, textAlign: 'center' }}>
          <button type="submit" className="link-button" style={{ color: 'var(--muted)', fontSize: 13 }}>
            Tidak sekarang, keluar
          </button>
        </form>
      </div>
    </main>
  );
}
