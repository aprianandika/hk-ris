import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { BRAND } from '@/lib/types';
import './globals.css';

// Font di-self-host (OFL, disalin dari FisioKu): fonts.googleapis.com tidak terjangkau dari
// jaringan pengembang, dan build jadi tidak butuh internet.
const heading = localFont({
  src: [
    { path: '../fonts/Poppins_500Medium.ttf', weight: '500' },
    { path: '../fonts/Poppins_600SemiBold.ttf', weight: '600' },
    { path: '../fonts/Poppins_700Bold.ttf', weight: '700' },
  ],
  variable: '--font-heading',
  display: 'swap',
});
const body = localFont({
  src: [
    { path: '../fonts/OpenSans_400Regular.ttf', weight: '400' },
    { path: '../fonts/OpenSans_600SemiBold.ttf', weight: '600' },
  ],
  variable: '--font-body',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: `${BRAND.product} · ${BRAND.company}`, template: `%s · ${BRAND.product}` },
  description: BRAND.tagline,
  applicationName: BRAND.product,
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: BRAND.product, statusBarStyle: 'default' },
};

export const viewport: Viewport = { themeColor: '#00674f', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${heading.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
