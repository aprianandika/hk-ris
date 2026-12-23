import Link from 'next/link';
import { karyawanByUser } from '@/lib/db/repo';
import { initials } from '@/lib/format';
import { requireKaryawan } from '@/lib/session';
import { FotoProfilForm } from '@/components/foto-profil-form';

export const metadata = { title: 'Foto profil' };

export default async function FotoProfilPage() {
  const user = await requireKaryawan();
  const emp = await karyawanByUser(user.id);
  return (
    <>
      <header className="kotak m-kepala pendek">
        <div className="spread">
          <h1>Foto profil</h1>
          <Link href="/saya" className="btn small" style={{ fontSize: 14 }}>
            Kembali
          </Link>
        </div>
      </header>
      <main className="m-main">
        {emp?.aktif ? (
          <FotoProfilForm foto={emp.foto} inisial={initials(user.name)} />
        ) : (
          <div className="alert warn">Akun belum terhubung ke data karyawan aktif. Hubungi HR.</div>
        )}
      </main>
    </>
  );
}
