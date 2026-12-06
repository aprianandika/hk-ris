import Link from 'next/link';
import { redirect } from 'next/navigation';
import { dbConfigured } from '@/lib/db/setup';
import { currentSession, HOME } from '@/lib/session';
import { BRAND } from '@/lib/types';
import { LoginForm } from '@/components/auth-forms';

export const metadata = { title: 'Masuk' };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const user = await currentSession().catch(() => undefined);
  if (user && !user.mustChangePassword) redirect(HOME[user.role]);
  return (
    <main className="solo">
      <img src="/brand/hk-logo.svg" alt="Hutan Kertas" className="solo-logo" width={168} height={82} />
      <div className="card">
        <div className="spread" style={{ marginBottom: 8 }}>
          <h1 style={{ fontSize: 20 }}>Masuk</h1>
          <span className="brand-tag">{BRAND.product}</span>
        </div>
        <p className="muted small">{BRAND.tagline}.</p>
        {dbConfigured() ? null : (
          <div className="alert warn" role="alert" style={{ marginBottom: 12 }}>
            Database belum diatur di server ini. Isi <span className="mono">DB_HOST</span>, <span className="mono">DB_NAME</span>,{' '}
            <span className="mono">DB_USER</span>, dan <span className="mono">DB_PASSWORD</span>, lalu deploy ulang.
          </div>
        )}
        <LoginForm />
      </div>
      <p className="small muted" style={{ textAlign: 'center', marginTop: 16 }}>
        Lupa PIN? Minta HR meresetnya. · <Link href="/privasi">Pemberitahuan privasi</Link>
      </p>
    </main>
  );
}
