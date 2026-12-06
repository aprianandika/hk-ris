import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getAbsen, getKaryawan, getPengaturan, listKaryawan } from '@/lib/db/repo';
import { jam, meter } from '@/lib/format';
import { longDate, now, wibDate, wibTime } from '@/lib/hadir/waktu';
import { requirePermission } from '@/lib/session';
import { KoreksiForm } from '@/components/hr-forms';
import { RadiusDiagram } from '@/components/radius-diagram';
import { Badge, PageHead } from '@/components/ui';

export const metadata = { title: 'Detail absensi' };

export default async function DetailAbsenPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission('foto.lihat');
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();
  const a = await getAbsen(Number(id));
  if (!a) notFound();
  const [k, p, semua] = await Promise.all([getKaryawan(a.karyawanId), getPengaturan(), listKaryawan()]);
  const titik = { name: p.lokasi.nama, latE6: p.lokasi.latE6, lngE6: p.lokasi.lngE6, radiusM: p.lokasi.radiusM };

  const sisi = (label: string, saat: Date | null, lat: number | null, lng: number | null, akurasi: number | null, jarak: number | null, foto: string | null) => (
    <div className="card">
      <h2>{label}</h2>
      {saat ? (
        <div className="grid grid-2" style={{ gap: 16, alignItems: 'start' }}>
          <div className="stack" style={{ gap: 8 }}>
            {foto ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto privat, dilayani route terproteksi
              <img src={`/api/foto/${foto}`} alt={`Selfie ${label.toLowerCase()} ${k?.nama ?? ''}`} className="selfie-thumb" loading="lazy" />
            ) : (
              <div className="selfie-thumb">{a.sumber === 'manual' && !lat ? 'Dicatat manual oleh HR' : `Foto sudah dihapus (masa simpan ${p.retensiFotoHari} hari)`}</div>
            )}
            <div className="small muted">Membuka foto tercatat di log audit.</div>
          </div>
          <div className="stack" style={{ gap: 10 }}>
            <dl className="dl small">
              <dt>Jam (server)</dt>
              <dd>
                <strong>{wibTime(saat)}</strong> WIB{wibDate(saat) !== a.tanggal ? ` (${longDate(wibDate(saat))})` : ''}
              </dd>
              <dt>Jarak</dt>
              <dd>{meter(jarak)}</dd>
              <dt>Akurasi GPS</dt>
              <dd>{akurasi !== null ? `±${akurasi} m` : '–'}</dd>
              <dt>Koordinat</dt>
              <dd className="mono">{lat !== null && lng !== null ? `${(lat / 1e6).toFixed(6)}, ${(lng / 1e6).toFixed(6)}` : '–'}</dd>
            </dl>
            {lat !== null && lng !== null ? (
              <RadiusDiagram point={titik} test={{ latE6: lat, lngE6: lng, within: (jarak ?? 0) <= p.lokasi.radiusM, distanceM: jarak ?? 0, pointName: p.lokasi.nama }} />
            ) : null}
          </div>
        </div>
      ) : (
        <div className="empty">Belum ada.</div>
      )}
    </div>
  );

  return (
    <>
      <PageHead
        crumbs="HR · Data absensi"
        title={`${k?.nama ?? 'Karyawan'} · ${longDate(a.tanggal)}`}
        lead={
          <>
            {a.shiftNama ? `Shift ${a.shiftNama} ${a.shiftMulai}–${a.shiftSelesai}` : 'Hari libur'} · masuk {jam(a.masuk)} · pulang {jam(a.pulang)}
          </>
        }
        actions={
          <Link className="btn" href={`/hr/absensi?karyawan=${a.karyawanId}&bulan=${a.tanggal.slice(0, 7)}`}>
            Riwayat bulan ini
          </Link>
        }
      />
      <div className="stack">
        <div className="row">
          {a.statusMasuk === 'telat' ? <Badge tone="warn">Telat {a.telatMenit} menit</Badge> : null}
          {a.statusMasuk === 'tepat' ? <Badge tone="good">Masuk tepat waktu</Badge> : null}
          {a.statusMasuk === 'libur' ? <Badge tone="info">Masuk di hari libur</Badge> : null}
          {a.statusPulang === 'cepat' ? <Badge tone="warn">Pulang cepat {a.cepatMenit} menit</Badge> : null}
          {a.dikoreksiOleh ? <Badge tone="info">Dikoreksi HR: {a.alasanKoreksi}</Badge> : null}
        </div>
        <div className="grid grid-2">
          {sisi('Masuk', a.masuk, a.masukLatE6, a.masukLngE6, a.masukAkurasiM, a.masukJarakM, a.masukFoto)}
          {sisi('Pulang', a.pulang, a.pulangLatE6, a.pulangLngE6, a.pulangAkurasiM, a.pulangJarakM, a.pulangFoto)}
        </div>
        <div className="card">
          <h2>Koreksi</h2>
          <KoreksiForm
            karyawan={semua.map((x) => ({ id: x.id, nama: x.nama }))}
            awal={{ empId: a.karyawanId, tanggal: a.tanggal, masuk: a.masuk ? wibTime(a.masuk) : undefined, pulang: a.pulang ? wibTime(a.pulang) : undefined, maxTanggal: wibDate(now()) }}
          />
        </div>
      </div>
    </>
  );
}
