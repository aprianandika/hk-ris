'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon, type NavIcon } from './nav-icons';
import { SIDEBAR_COOKIE } from '@/lib/sidebar';

export interface NavGroup {
  label: string;
  items: Array<{ href: string; label: string; icon: NavIcon }>;
}

export function SidebarNav({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  // Tautan paling spesifik yang cocok dianggap aktif (mis. /promosi/V-01 → Lowongan).
  const active = groups
    .flatMap((g) => g.items.map((i) => i.href))
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
  return (
    <nav aria-label="Menu utama" className="stack" style={{ gap: 14 }}>
      {groups.map((g) => (
        <div key={g.label} className="nav-group">
          <div className="nav-label">{g.label}</div>
          {g.items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="nav-link"
              title={item.label}
              aria-current={item.href === active ? 'page' : undefined}
              onClick={onNavigate}
            >
              <Icon name={item.icon} />
              <span className="nav-text">{item.label}</span>
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

/**
 * Kerangka aplikasi. Desktop: sidebar bisa diciutkan menjadi deretan ikon, pilihannya
 * disimpan di cookie agar server merender lebar yang sama (tanpa kedip). Ponsel: menu
 * tertutup dan dibuka lewat tombol ☰.
 */
export function AppShell({
  initialCollapsed,
  brand,
  groups,
  foot,
  children,
}: {
  initialCollapsed: boolean;
  brand: React.ReactNode;
  groups: NavGroup[];
  foot: React.ReactNode;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setMenuOpen(false), [pathname]);

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? 'collapsed' : 'expanded'}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <div className={`shell${collapsed ? ' collapsed' : ''}${menuOpen ? ' menu-open' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-head">
          {brand}
          <button
            type="button"
            className="icon-button sidebar-toggle"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Perluas menu' : 'Ciutkan menu'}
            title={collapsed ? 'Perluas menu' : 'Ciutkan menu'}
          >
            <Icon name={collapsed ? 'expand' : 'collapse'} />
          </button>
          <button
            type="button"
            className="icon-button menu-toggle"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            aria-controls="sidebar-menu"
            aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'}
          >
            <Icon name="menu" />
          </button>
        </div>
        <div id="sidebar-menu" className="sidebar-body">
          <SidebarNav groups={groups} onNavigate={() => setMenuOpen(false)} />
          <div className="sidebar-foot">{foot}</div>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
