import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { can, requireUser } from '@/lib/session';
import type { User } from '@/lib/db/auth';
import { ROLE_LABEL } from '@/lib/types';
import { initials } from '@/lib/format';
import { SIDEBAR_COOKIE } from '@/lib/sidebar';
import { AppShell, type NavGroup } from '@/components/sidebar';
import { Icon } from '@/components/nav-icons';
import { logout } from '../actions/session';

export const dynamic = 'force-dynamic';

function navFor(user: User): NavGroup[] {
  if (can(user, 'owner.lihat')) return [{ label: 'Owner', items: [{ href: '/owner', label: 'Dashboard', icon: 'chart' }] }];
  const groups: NavGroup[] = [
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
        // Hanya Admin HR (superadmin) yang bisa membuat & mengelola akun HR/Owner.
        ...(can(user, 'pengguna.kelola') ? [{ href: '/hr/pengguna', label: 'Akun HR & Owner', icon: 'key' as const }] : []),
        { href: '/hr/audit', label: 'Log audit', icon: 'shield' },
      ],
    },
  ];
  return groups;
}

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.role === 'karyawan') notFound();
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
            <span className="avatar foot-avatar">{initials(user.name)}</span>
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
