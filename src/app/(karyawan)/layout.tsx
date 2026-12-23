import { can, requireKaryawan } from '@/lib/session';
import { KaryawanNav } from '@/components/karyawan-nav';

export const dynamic = 'force-dynamic';

/** Setiap halaman membawa kepala hijaunya sendiri (.m-kepala) diikuti .m-main. */
export default async function KaryawanLayout({ children }: { children: React.ReactNode }) {
  const user = await requireKaryawan();
  return (
    <div className="m-app">
      {children}
      <KaryawanNav panel={can(user, 'hr.lihat')} />
    </div>
  );
}
