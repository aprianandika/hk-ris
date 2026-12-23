import Link from 'next/link';
import { getPengaturan, statistikFoto, UJI_LOKASI_JAM, ujiLokasiSampai } from '@/lib/db/repo';
import { ubahUjiLokasi } from '@/app/actions/hr';
import { can, requirePermission } from '@/lib/session';
import { MiniAction, PengaturanForm, PurgeButton } from '@/components/hr-forms';
import { RadiusDiagram } from '@/components/radius-diagram';
import { Badge, PageHead } from '@/components/ui';
import { longDate, now, wibDate, wibTime } from '@/lib/hadir/waktu';

export const metadata = { title: 'Lokasi & privasi' };

export default async function PengaturanPage() {
  const superadmin = can(await requirePermission('hr.lihat'), 'pengguna.kelola');
  const [p, foto, uji] = await Promise.all([getPengaturan(), statistikFoto(), ujiLokasiSampai(now())]);
  const lat = (p.lokasi.latE6 / 1e6).toFixed(6);
  const lng = (p.lokasi.lngE6 / 1e6).toFixed(6);
  return (
    <>
      <PageHead crumbs="HR · Pengaturan" title="Lokasi absen & privasi" />
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2>Titik & radius absen</h2>
          <PengaturanForm awal={{ nama: p.lokasi.nama, lat, lng, radius: p.lokasi.radiusM, akurasi: p.lokasi.akurasiMaksM, retensi: p.retensiFotoHari, kontak: p.kontakData }} />
          <p className="small muted" style={{ marginTop: 12 }}>
            Titik bawaan = pin Google Maps Hutan Kertas (J8PJ+JJ Kutamekar, Ciampel). Cek titik di{' '}
            <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer">
              Google Maps
            </a>
            . GPS HP biasanya meleset 10–50 m; radius terlalu kecil membuat karyawan di sudut area gagal absen.
          </p>
        </div>
        <div className="stack">
          <div className="card">
            <h2>Area absen</h2>
            <RadiusDiagram point={{ name: p.lokasi.nama, latE6: p.lokasi.latE6, lngE6: p.lokasi.lngE6, radiusM: p.lokasi.radiusM }} />
          </div>
          {superadmin || uji ? (
            <div className="card">
              <div className="spread">
                <h2>Mode uji lokasi</h2>
                {uji ? <Badge tone="warn">Menyala s.d. {wibTime(uji)}</Badge> : <Badge>Mati</Badge>}
              </div>
              <p className="small muted">
                Absen diterima dari mana saja, juga tanpa GPS. Berlaku untuk <strong>semua akun</strong>, mati sendiri setelah {UJI_LOKASI_JAM} jam, dan absennya
                ditandai &ldquo;Uji&rdquo;. Selfie tetap wajib.
              </p>
              {superadmin ? (
                <MiniAction
                  key={uji ? 'nyala' : 'mati'}
                  action={ubahUjiLokasi}
                  fields={{ nyala: uji ? '0' : '1' }}
                  label={uji ? 'Matikan mode uji' : 'Nyalakan mode uji'}
                  tone={uji ? 'primary' : 'danger'}
                  confirm={uji ? undefined : `Lewati cek lokasi untuk semua akun selama ${UJI_LOKASI_JAM} jam?`}
                />
              ) : null}
            </div>
          ) : null}
          <div className="card">
            <h2>Foto selfie tersimpan</h2>
            <dl className="dl small" style={{ marginBottom: 12 }}>
              <dt>Jumlah</dt>
              <dd>{foto.jumlah.toLocaleString('id-ID')} foto</dd>
              <dt>Ukuran</dt>
              <dd>
                {foto.bytes < 1_048_576
                  ? `${Math.ceil(foto.bytes / 1024).toLocaleString('id-ID')} KB`
                  : `${(foto.bytes / 1_048_576).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`}
              </dd>
              <dt>Tertua</dt>
              <dd>{foto.tertua ? longDate(wibDate(foto.tertua)) : '–'}</dd>
              <dt>Masa simpan</dt>
              <dd>{p.retensiFotoHari} hari, lalu dihapus otomatis</dd>
            </dl>
            <PurgeButton />
            <p className="small muted" style={{ marginTop: 12 }}>
              Pemberitahuan yang dilihat karyawan: <Link href="/privasi">/privasi</Link>. Teksnya masih draf. Minta HR/penasihat hukum perusahaan meninjau
              sebelum dipakai resmi.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
