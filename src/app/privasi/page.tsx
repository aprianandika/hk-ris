import Link from 'next/link';
import { getPengaturan, type Pengaturan } from '@/lib/db/repo';
import { ensureDb } from '@/lib/db/setup';
import { LOKASI_DEFAULT } from '@/lib/hadir/aturan';
import { RETENSI_DEFAULT } from '@/lib/db/repo';
import { Lembar } from '@/components/lembar';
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
    <Lembar judul="Privasi absensi" lebar bawah={<Link href="/">Kembali</Link>}>
      <PrivasiTeks p={p} />
    </Lembar>
  );
}
