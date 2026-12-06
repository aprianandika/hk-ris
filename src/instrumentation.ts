// Saat server start: migrasi, isi awal, dan akun pertama disiapkan, sehingga kesalahan koneksi
// langsung terlihat di log dan request pertama tidak menunggu.
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (!process.env.DATABASE_URL && !process.env.DB_HOST) {
    console.error('[HK-RIS] Database belum diatur: isi DB_HOST, DB_NAME, DB_USER, DB_PASSWORD.');
    return;
  }
  const { ensureDb } = await import('./lib/db/setup');
  try {
    await ensureDb();
    console.log('[HK-RIS] Database siap.');
  } catch (err) {
    // Server tetap jalan; halaman akan mencoba lagi dan /healthz menampilkan penyebabnya.
    console.error('[HK-RIS] GAGAL DATABASE:', err instanceof Error ? err.message : err);
  }
}
