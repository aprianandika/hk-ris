import { redirect } from 'next/navigation';
import { getPengaturan, sudahSetuju } from '@/lib/db/repo';
import { can, currentSession, HOME } from '@/lib/session';
import { CONSENT_VERSION } from '@/lib/types';
import { ConsentForm } from '@/components/auth-forms';
import { Lembar } from '@/components/lembar';
import { PrivasiTeks } from '@/components/privasi-teks';
import { logout } from '../actions/session';

export const metadata = { title: 'Persetujuan privasi' };
export const dynamic = 'force-dynamic';

export default async function PersetujuanPage() {
  const user = await currentSession();
  if (!user) redirect('/login');
  if (user.mustChangePassword) redirect('/akun/password');
  if (!can(user, 'absen')) redirect(HOME[user.role]);
  if (await sudahSetuju(user.id, CONSENT_VERSION)) redirect('/absen');
  const p = await getPengaturan();
  return (
    <Lembar judul="Sebelum mulai absen" lebar>
        <p className="muted small">Halo {user.name}. Baca pemberitahuan ini sampai selesai, ya.</p>
        <PrivasiTeks p={p} />
        <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '16px 0' }} />
        <ConsentForm />
        <form action={logout} style={{ marginTop: 12, textAlign: 'center' }}>
          <button type="submit" className="link-button" style={{ color: 'var(--muted)', fontSize: 13 }}>
            Tidak sekarang, keluar
          </button>
        </form>
    </Lembar>
  );
}
