import { absenHari, absenTerbuka, getPengaturan, izinAntara, karyawanByUser, listShifts, pengecualianAntara } from '@/lib/db/repo';
import { shiftEfektif } from '@/lib/hadir/aturan';
import { longDate, now, wibDate, wibTime } from '@/lib/hadir/waktu';
import { requireKaryawan } from '@/lib/session';
import { AbsenPanel } from '@/components/absen-panel';
import { Badge } from '@/components/ui';

export const metadata = { title: 'Absen' };

export default async function AbsenPage() {
  const user = await requireKaryawan();
  const emp = await karyawanByUser(user.id);
  if (!emp || !emp.aktif) {
    return (
      <div className="alert warn" role="alert">
        Akun Anda belum terhubung ke data karyawan aktif. Hubungi HR.
      </div>
    );
  }
  const saat = now();
  const tanggal = wibDate(saat);
  const [p, shifts, ex, hariIni, terbuka, izin] = await Promise.all([
    getPengaturan(),
    listShifts(),
    pengecualianAntara(tanggal, tanggal),
    absenHari(emp.id, tanggal),
    absenTerbuka(emp.id, new Date(saat.getTime() - 20 * 3_600_000)),
    izinAntara(tanggal, tanggal, emp.id),
  ]);
  const shift = shiftEfektif(emp, tanggal, ex.get(emp.id), new Map(shifts.map((s) => [s.id, s])));
  const selesai = !terbuka && hariIni?.masuk && hariIni.pulang;
  const jenis: 'masuk' | 'pulang' = terbuka ? 'pulang' : 'masuk';

  return (
    <>
      <section className="hero">
        <div className="small muted">{longDate(tanggal)}</div>
        <div style={{ marginTop: 6, fontWeight: 600 }}>
          {shift ? `Shift ${shift.nama} · ${shift.mulai}–${shift.selesai}` : 'Hari ini jadwal Anda libur'}
        </div>
        <div className="row" style={{ marginTop: 10, gap: 6 }}>
          {terbuka ? (
            <Badge tone="accent">Masuk {wibTime(terbuka.masuk!)}</Badge>
          ) : hariIni?.masuk ? (
            <Badge tone="accent">Masuk {wibTime(hariIni.masuk)}</Badge>
          ) : (
            <Badge tone="neutral">Belum absen masuk</Badge>
          )}
          {hariIni?.pulang ? <Badge tone="accent">Pulang {wibTime(hariIni.pulang)}</Badge> : null}
          {hariIni?.statusMasuk === 'telat' ? <Badge tone="warn">Telat {hariIni.telatMenit} m</Badge> : null}
        </div>
      </section>

      {izin[0] ? (
        <div className="alert info" role="status">
          Hari ini tercatat <strong>{izin[0].jenis}</strong>
          {izin[0].catatan ? ` (${izin[0].catatan})` : ''}. Tidak perlu absen kecuali Anda tetap bekerja.
        </div>
      ) : null}
      {!shift && !terbuka && !selesai ? (
        <div className="alert warn" role="status">
          Jadwal Anda hari ini libur. Bila tetap masuk kerja, absen akan dicatat sebagai &ldquo;masuk di hari libur&rdquo;.
        </div>
      ) : null}

      {selesai ? (
        <div className="card" style={{ textAlign: 'center' }}>
          <h2 style={{ marginBottom: 4 }}>Absen hari ini lengkap</h2>
          <p className="muted" style={{ margin: 0 }}>
            Masuk {wibTime(hariIni!.masuk!)} · Pulang {wibTime(hariIni!.pulang!)}. Terima kasih!
          </p>
        </div>
      ) : (
        <AbsenPanel
          jenis={jenis}
          serverNow={saat.getTime()}
          lokasi={{ nama: p.lokasi.nama, latE6: p.lokasi.latE6, lngE6: p.lokasi.lngE6, radiusM: p.lokasi.radiusM, akurasiMaksM: p.lokasi.akurasiMaksM }}
        />
      )}
    </>
  );
}
