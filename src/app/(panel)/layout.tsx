import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { can, requireUser } from '@/lib/session';
import type { User } from '@/lib/db/auth';
import { ROLE_LABEL } from '@/lib/types';
import { SIDEBAR_COOKIE } from '@/lib/sidebar';
import { AppShell, type NavGroup } from '@/components/sidebar';
import { Avatar } from '@/components/ui';
import { karyawanByUser } from '@/lib/db/repo';
import { Icon } from '@/components/nav-icons';
import { logout } from '../actions/session';

export const dynamic = 'force-dynamic';

function navFor(user: User): NavGroup[] {
  const groups: NavGroup[] = [
    // HR juga karyawan: absen & riwayatnya sendiri memakai layar yang sama dengan karyawan lain.
    ...(can(user, 'absen') ? [{ label: 'Saya', items: [{ href: '/absen', label: 'Absen saya', icon: 'pin' as const }] }] : []),
    {
      label: 'Kehadiran',
      items: [
        { href: '/hr', label: 'Hari ini', icon: 'home' },
        { href: '/hr/absensi', label: 'Data absensi', icon: 'list' },
        { href: '/hr/laporan', label: 'Laporan bulanan', icon: 'file' },
        { href: '/hr/izin', label: 'Izin / sakit / cuti', icon: 'leaf' },
      ],
    },
    {
      label: 'Data',
      items: [
        { href: '/hr/karyawan', label: 'Karyawan', icon: 'users' },
        { href: '/hr/jadwal', label: 'Jadwal', icon: 'calendar' },
        { href: '/hr/shift', label: 'Shift', icon: 'clock' },
      ],
    },
    {
      label: 'Pengaturan',
      items: [
        { href: '/hr/pengaturan', label: 'Lokasi & privasi', icon: 'sliders' },
        // Hanya Superadmin yang bisa menambah & mencabut akun HR.
        ...(can(user, 'pengguna.kelola') ? [{ href: '/hr/pengguna', label: 'Akun HR & owner', icon: 'key' as const }] : []),
        { href: '/hr/audit', label: 'Log audit', icon: 'shield' },
      ],
    },
  ];
  return groups;
}

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.role === 'karyawan') notFound();
  const foto = can(user, 'absen') ? (await karyawanByUser(user.id))?.foto : null;
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === 'collapsed';
  return (
    <AppShell
      initialCollapsed={collapsed}
      groups={navFor(user)}
      brand={
        <div className="brand">
          <img src="/brand/hk-logo-white.svg" alt="Hutan Kertas" className="brand-logo" width={92} height={45} />
          <div className="brand-text">
            <span className="brand-tag">HK-RIS</span>
          </div>
        </div>
      }
      foot={
        <>
          <div className="foot-user" title={`${user.name} · ${user.title}`}>
            <Avatar nama={user.name} foto={foto} className="foot-avatar" />
            <span className="foot-text">
              <strong>{user.name}</strong>
              {ROLE_LABEL[user.role]}
            </span>
          </div>
          <Link href="/akun/password" className="link-button foot-logout" title="Ganti password">
            <Icon name="key" className="nav-icon small-icon" />
            <span className="foot-text">Ganti password</span>
          </Link>
          <form action={logout}>
            <button type="submit" className="link-button foot-logout" title="Keluar">
              <Icon name="logout" className="nav-icon small-icon" />
              <span className="foot-text">Keluar</span>
            </button>
          </form>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
