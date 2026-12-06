import Link from 'next/link';
import { can, requirePermission } from '@/lib/session';
import { ImporForm } from '@/components/impor-form';
import { PageHead } from '@/components/ui';

export const metadata = { title: 'Impor data' };

export default async function ImporPage() {
  const user = await requirePermission('hr.ubah');
  const admin = can(user, 'pengguna.kelola');
  return (
    <>
      <PageHead
        crumbs="HR · Data · Karyawan"
        title="Impor data dari template"
        lead="Isi data asli Hutan Kertas sekaligus: shift, karyawan, akun HR & Owner, dan kontak penanggung jawab data."
        actions={
          <Link className="btn" href="/hr/karyawan">
            Kembali ke Karyawan
          </Link>
        }
      />
      <div className="stack">
        <div className="card no-print">
          <h2>1. Unduh & isi template</h2>
          <p className="small muted">
            Sheet <strong>Petunjuk</strong> menjelaskan cara mengisi. Sel kuning muda diisi; baris abu-abu bertanda CONTOH diabaikan. File berisi data pribadi karyawan —
            simpan di folder terbatas dan hapus salinan setelah impor.
          </p>
          {admin ? null : (
            <p className="small" style={{ color: 'var(--warn)' }}>
              Sheet <strong>Akun HR &amp; Owner</strong> hanya bisa diproses Admin HR. Kosongkan sheet itu bila Anda yang mengunggah.
            </p>
          )}
          <a className="btn sun" href="/template/Template-Data-HK-RIS.xlsx" download>
            Unduh Template-Data-HK-RIS.xlsx
          </a>
        </div>
        <ImporForm />
      </div>
    </>
  );
}
