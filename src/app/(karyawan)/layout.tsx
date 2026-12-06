import { requireKaryawan } from '@/lib/session';
import { KaryawanNav } from '@/components/karyawan-nav';

export const dynamic = 'force-dynamic';

export default async function KaryawanLayout({ children }: { children: React.ReactNode }) {
  const user = await requireKaryawan();
  return (
    <div className="m-app">
      <header className="m-top">
        <img src="/brand/hk-logo.svg" alt="Hutan Kertas" width={84} height={41} />
        <div className="who">
          <strong>{user.name}</strong>
          {user.title}
        </div>
      </header>
      <main className="m-main">{children}</main>
      <KaryawanNav />
    </div>
  );
}
