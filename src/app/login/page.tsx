import Link from 'next/link';
import { redirect } from 'next/navigation';
import { dbConfigured } from '@/lib/db/setup';
import { currentSession, HOME } from '@/lib/session';
import { LoginForm } from '@/components/auth-forms';

export const metadata = { title: 'Masuk' };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const user = await currentSession().catch(() => undefined);
  if (user && !user.mustChangePassword) redirect(HOME[user.role]);
  return (
    <main className="kotak masuk">
      <div className="masuk-isi">
        <div className="masuk-atas">Absensi karyawan</div>
        <h1>
          <img src="/brand/hk-logo-white.svg" alt="Hutan Kertas" width={208} height={101} />
        </h1>
        {dbConfigured() ? null : (
          <div className="alert warn" role="alert" style={{ marginBottom: 12 }}>
            Database belum diatur di server ini. Isi <span className="mono">DB_HOST</span>, <span className="mono">DB_NAME</span>,{' '}
            <span className="mono">DB_USER</span>, dan <span className="mono">DB_PASSWORD</span>, lalu deploy ulang.
          </div>
        )}
        <LoginForm />
        <div className="masuk-bawah">
          <Link href="/privasi" className="btn garis">
            Pemberitahuan privasi
          </Link>
          <span>HK-RIS</span>
        </div>
      </div>
    </main>
  );
}
