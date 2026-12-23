'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type NavIcon } from './nav-icons';

const ITEMS: Array<{ href: string; label: string; icon: NavIcon }> = [
  { href: '/absen', label: 'Beranda', icon: 'home' },
  { href: '/riwayat', label: 'Riwayat', icon: 'calendar' },
  { href: '/saya', label: 'Saya', icon: 'user' },
];

export function KaryawanNav({ panel = false }: { panel?: boolean }) {
  const pathname = usePathname();
  const items = panel ? [...ITEMS, { href: '/hr', label: 'Panel HR', icon: 'users' as const }] : ITEMS;
  return (
    <nav className="m-nav" aria-label="Menu karyawan">
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={pathname === i.href ? 'page' : undefined}>
          <Icon name={i.icon} />
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
