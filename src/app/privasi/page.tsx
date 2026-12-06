import Link from 'next/link';
import { getPengaturan, type Pengaturan } from '@/lib/db/repo';
import { ensureDb } from '@/lib/db/setup';
import { LOKASI_DEFAULT } from '@/lib/hadir/aturan';
import { RETENSI_DEFAULT } from '@/lib/db/repo';
import { PrivasiTeks } from '@/components/privasi-teks';

export const metadata = { title: 'Pemberitahuan privasi' };
export const dynamic = 'force-dynamic';

/** Halaman publik: bisa dibaca sebelum login. */
export default async function PrivasiPage() {
  let p: Pengaturan = { lokasi: LOKASI_DEFAULT, retensiFotoHari: RETENSI_DEFAULT, kontakData: 'HR Hutan Kertas' };
  try {
    await ensureDb();
    p = await getPengaturan();
  } catch {
    // Database belum siap: tampilkan nilai bawaan.
  }
  return (
    <main className="solo" style={{ maxWidth: 640 }}>
      <img src="/brand/hk-logo.svg" alt="Hutan Kertas" className="solo-logo" width={168} height={82} />
      <div className="card">
        <h1 style={{ fontSize: 20, marginBottom: 8 }}>Pemberitahuan privasi absensi</h1>
        <PrivasiTeks p={p} />
      </div>
      <p className="small" style={{ textAlign: 'center', marginTop: 16 }}>
        <Link href="/">Kembali</Link>
      </p>
    </main>
  );
}
