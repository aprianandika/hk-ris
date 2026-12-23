// Ikon garis sederhana untuk menu; terlihat sendirian saat sidebar diciutkan.

export type NavIcon =
  | 'home'
  | 'users'
  | 'clock'
  | 'calendar'
  | 'list'
  | 'file'
  | 'leaf'
  | 'sliders'
  | 'key'
  | 'logout'
  | 'collapse'
  | 'expand'
  | 'menu'
  | 'pin'
  | 'camera'
  | 'shield'
  | 'history'
  | 'user'
  | 'chart'
  | 'masuk'
  | 'keluar'
  | 'tukar'
  | 'cek';

const PATHS: Record<NavIcon, string> = {
  home: 'M3 10.5 12 3l9 7.5M5 9.5V21h5v-6h4v6h5V9.5',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2 20c0-3.5 3-5.5 7-5.5s7 2 7 5.5M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c2.4.6 4 2.4 4 5.2',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4M8 14h3M13 14h3M8 17.5h3',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  leaf: 'M5 19c8 0 14-6 14-14C11 5 5 11 5 19ZM5 19l7-7',
  sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4',
  key: 'M15 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12.2 11.8 4 20M7 17l2 2M5 19l2 2',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  collapse: 'M15 6l-6 6 6 6',
  expand: 'M9 6l6 6-6 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  pin: 'M12 21s-6.5-5.8-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 15.2 12 21 12 21ZM12 12.3a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  shield: 'M12 3 4.5 6v5.5c0 4.6 3.1 8.3 7.5 9.5 4.4-1.2 7.5-4.9 7.5-9.5V6L12 3ZM9 12l2 2 4-4',
  history: 'M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4M12 8v4l3 2',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5',
  masuk: 'M14 4h5v16h-5M4 12h11M11 8l4 4-4 4',
  keluar: 'M10 4H5v16h5M9 12h11M16 8l4 4-4 4',
  tukar: 'M4 9.5a8 8 0 0 1 15-1.5M20 14.5A8 8 0 0 1 5 16M19 3v5h-5M5 21v-5h5',
  cek: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 12l3 3 5-6',
  chart: 'M4 20V11M10 20V5M16 20v-6M2 20h20',
};

export function Icon({ name, className = 'nav-icon' }: { name: NavIcon; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
