'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type NavIcon } from './nav-icons';

const ITEMS: Array<{ href: string; label: string; icon: NavIcon }> = [
  { href: '/absen', label: 'Absen', icon: 'pin' },
  { href: '/riwayat', label: 'Riwayat', icon: 'history' },
  { href: '/saya', label: 'Saya', icon: 'user' },
];

export function KaryawanNav() {
  const pathname = usePathname();
  return (
    <nav className="m-nav" aria-label="Menu karyawan">
      {ITEMS.map((i) => (
        <Link key={i.href} href={i.href} aria-current={pathname === i.href ? 'page' : undefined}>
          <Icon name={i.icon} />
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
