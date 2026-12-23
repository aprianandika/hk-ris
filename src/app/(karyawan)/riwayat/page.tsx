import Link from 'next/link';
import { absenAntara, izinAntara, karyawanByUser } from '@/lib/db/repo';
import { rencanaShift } from '@/lib/hadir/aturan';
import { ringkasHari } from '@/lib/hadir/harian';
import { konteksJadwal, rekapUntukBulan } from '@/lib/hadir/data';
import { HARI_PENDEK, isMonth, monthDates, monthLabel, now, shiftMonth, weekday, wibDate, durasi } from '@/lib/hadir/waktu';
import { persen } from '@/lib/format';
import { requireKaryawan } from '@/lib/session';
import { Kalender } from '@/components/kalender';
import { Badge, Cap } from '@/components/ui';

export const metadata = { title: 'Riwayat' };

export default async function RiwayatPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const user = await requireKaryawan();
  const emp = await karyawanByUser(user.id);
  if (!emp)
    return (
      <>
        <header className="kotak m-kepala pendek">
          <h1>Riwayat absen</h1>
        </header>
        <main className="m-main">
          <div className="alert warn">Akun belum terhubung ke data karyawan.</div>
        </main>
      </>
    );
  const hariIni = wibDate(now());
  const sp = await searchParams;
  const bulan = sp.bulan && isMonth(sp.bulan) && sp.bulan <= hariIni.slice(0, 7) ? sp.bulan : hariIni.slice(0, 7);
  const tanggal = monthDates(bulan);
  const dari = tanggal[0]!;
  const sampai = tanggal[tanggal.length - 1]!;
  const [rekap, absen, izin, ctx] = await Promise.all([
    rekapUntukBulan(bulan, emp.id),
    absenAntara(dari, sampai, emp.id),
    izinAntara(dari, sampai, emp.id),
    konteksJadwal(dari, sampai, { termasukNonaktif: true }),
  ]);
  const r = rekap.perKaryawan.get(emp.id);
  const absenBy = new Map(absen.map((a) => [a.tanggal, a]));
  const izinBy = new Map(izin.map((i) => [i.tanggal, i]));
  const ringkas = (t: string) => ringkasHari({ tanggal: t, hariIni, absen: absenBy.get(t), izin: izinBy.get(t), jadwal: ctx.shiftUntuk(emp.id, t) });
  const nilai = (t: string) => t <= hariIni && t >= emp.tglMasuk;
  const hari = tanggal.filter(nilai).reverse();

  return (
    <>
      <header className="kotak m-kepala pendek">
        <div className="spread">
          <h1>Riwayat absen</h1>
          <div className="row">
            <Link className="btn small" href={`/riwayat?bulan=${shiftMonth(bulan, -1)}`} aria-label="Bulan sebelumnya">
              ‹
            </Link>
            <strong>{monthLabel(bulan)}</strong>
            {bulan < hariIni.slice(0, 7) ? (
              <Link className="btn small" href={`/riwayat?bulan=${shiftMonth(bulan, 1)}`} aria-label="Bulan berikutnya">
                ›
              </Link>
            ) : null}
          </div>
        </div>
      </header>
      <main className="m-main">
        <section className="card">
          <Kalender sel={tanggal.map((t) => (nilai(t) ? { tanggal: t, ...ringkas(t) } : { tanggal: t }))} hariIni={hariIni} href={(t) => `#h${t}`} />
          {r ? (
            <div className="angka3">
              <div>
                <b>{persen(r.persenHadir)}</b>
                <span className="small muted">Kehadiran</span>
              </div>
              <div>
                <b>{r.hadir}</b>
                <span className="small muted">Hadir</span>
              </div>
              <div>
                <b>{r.telat}</b>
                <span className="small muted">Telat{r.telat ? <span className="nowrap"> {durasi(r.telatMenit)}</span> : null}</span>
              </div>
              <div>
                <b>{r.alpa}</b>
                <span className="small muted">Tidak absen</span>
              </div>
            </div>
          ) : null}
        </section>

        {hari.length === 0 ? (
          <div className="card empty">Belum ada hari kerja di bulan ini.</div>
        ) : (
          <ul className="hari-list">
            {hari.map((t) => {
              const a = absenBy.get(t);
              const s = rencanaShift(ctx.shiftUntuk(emp.id, t));
              const { label, tone } = ringkas(t);
              const catatan = a?.masuk
                ? [
                    a.pulang ? durasi(Math.round((a.pulang.getTime() - a.masuk.getTime()) / 60_000)) : t < hariIni ? 'belum absen pulang' : '',
                    a.shiftNama ?? '',
                    a.statusPulang === 'long' ? 'long shift' : '',
                    a.statusPulang === 'cepat' ? `pulang cepat ${durasi(a.cepatMenit)}` : '',
                    a.dikoreksiOleh ? 'dikoreksi HR' : '',
                  ].filter(Boolean)
                : s ? [`Shift ${s.nama} ${s.mulai}–${s.selesai}`] : [];
              return (
                <li key={t} id={`h${t}`}>
                  <div className={`tgl badge-warna ${tone}`}>
                    <strong>{Number(t.slice(8, 10))}</strong>
                    {HARI_PENDEK[weekday(t)]}
                  </div>
                  <div className="isi-hari">
                    {a?.masuk ? (
                      <div>
                        <Cap d={a.masuk} />
                        {a.pulang ? (
                          <>
                            {' '}
                            <span className="muted">–</span> <Cap d={a.pulang} />
                          </>
                        ) : null}
                      </div>
                    ) : null}
                    {catatan.length ? (
                      <div className="small muted butir">
                        {catatan.map((c) => (
                          <span key={c}>{c}</span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <Badge tone={tone}>{label}</Badge>
                </li>
              );
            })}
          </ul>
        )}
        <p className="small" style={{ textAlign: 'center', margin: '4px 0 0' }}>
          Ada yang salah? Sampaikan ke HR untuk dikoreksi.
        </p>
      </main>
    </>
  );
}
