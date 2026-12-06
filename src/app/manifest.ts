import type { MetadataRoute } from 'next';

/** PWA: karyawan memasang HK-RIS ke layar utama HP ("Tambahkan ke Layar Utama"). Tanpa mode offline. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'HK-RIS · Hutan Kertas',
    short_name: 'HK-RIS',
    description: 'Absensi dan data karyawan Hutan Kertas',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f7f5ef',
    theme_color: '#00674f',
    lang: 'id',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
