import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true },
  // Folder induk di mesin pengembang punya node_modules sendiri; root proyek ditetapkan eksplisit.
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
  // Header keamanan. Kamera & lokasi hanya untuk situs ini sendiri (halaman absen); mikrofon dll. mati.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), interest-cohort=()' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        ],
      },
      // Template berisi struktur saja (tanpa data pribadi), tetapi jangan di-cache lama: bisa diperbarui.
      { source: '/template/:file*', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    ];
  },
  experimental: {
    // Mesin build Hostinger punya 64 core: tanpa batas ini Next membuka 63 worker, masing-masing
    // memuat thread pool SWC, lalu build gagal "os error 11" karena batas thread paket shared.
    cpus: 1,
  },
};

export default nextConfig;
