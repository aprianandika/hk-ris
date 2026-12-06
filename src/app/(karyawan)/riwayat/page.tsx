import Link from 'next/link';
import { absenAntara, izinAntara, karyawanByUser } from '@/lib/db/repo';
import { konteksJadwal, rekapUntukBulan } from '@/lib/hadir/data';
import { HARI_PENDEK, isMonth, monthDates, monthLabel, now, shiftMonth, weekday, wibDate, durasi } from '@/lib/hadir/waktu';
import { jam, persen } from '@/lib/format';
import { requireKaryawan } from '@/lib/session';
import { Badge } from '@/components/ui';

export const metadata = { title: 'Riwayat' };

export default async function RiwayatPage({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const user = await requireKaryawan();
  const emp = await karyawanByUser(user.id);
  if (!emp) return <div className="alert warn">Akun belum terhubung ke data karyawan.</div>;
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
  const hari = tanggal.filter((t) => t <= hariIni && t >= emp.tglMasuk).reverse();

  return (
    <>
      <div className="spread">
        <h1 style={{ fontSize: 20 }}>Riwayat absen</h1>
        <div className="row">
          <Link className="btn small" href={`/riwayat?bulan=${shiftMonth(bulan, -1)}`} aria-label="Bulan sebelumnya">
            ‹
          </Link>
          <strong className="small">{monthLabel(bulan)}</strong>
          {bulan < hariIni.slice(0, 7) ? (
            <Link className="btn small" href={`/riwayat?bulan=${shiftMonth(bulan, 1)}`} aria-label="Bulan berikutnya">
              ›
            </Link>
          ) : null}
        </div>
      </div>

      {r ? (
        <div className="grid grid-4" style={{ gap: 10 }}>
          <div className="card kpi accent">
            <div className="value">{persen(r.persenHadir)}</div>
            <div className="label">Kehadiran</div>
          </div>
          <div className="card kpi">
            <div className="value">{r.hadir}</div>
            <div className="label">Hadir</div>
          </div>
          <div className="card kpi sun">
            <div className="value">{r.telat}</div>
            <div className="label">Telat ({r.telatMenit} m)</div>
          </div>
          <div className="card kpi">
            <div className="value">{r.alpa}</div>
            <div className="label">Tanpa keterangan</div>
          </div>
        </div>
      ) : null}

      <div className="card">
        {hari.length === 0 ? (
          <div className="empty">Belum ada hari kerja di bulan ini.</div>
        ) : (
          <ul className="day-list">
            {hari.map((t) => {
              const a = absenBy.get(t);
              const i = izinBy.get(t);
              const s = ctx.shiftUntuk(emp.id, t);
              const d = Number(t.slice(8, 10));
              let badge: React.ReactNode;
              if (a?.masuk) {
                badge =
                  a.statusMasuk === 'telat' ? (
                    <Badge tone="warn">Telat {a.telatMenit} m</Badge>
                  ) : a.statusMasuk === 'libur' ? (
                    <Badge tone="info">Masuk hari libur</Badge>
                  ) : (
                    <Badge tone="good">Tepat waktu</Badge>
                  );
              } else if (i) badge = <Badge tone="info">{i.jenis[0]!.toUpperCase() + i.jenis.slice(1)}</Badge>;
              else if (!s) badge = <Badge tone="neutral">Libur</Badge>;
              else if (t === hariIni) badge = <Badge tone="neutral">Belum absen</Badge>;
              else badge = <Badge tone="bad">Tidak absen</Badge>;
              return (
                <li key={t}>
                  <div className="d">
                    <strong>{d}</strong>
                    <span>{HARI_PENDEK[weekday(t)]}</span>
                  </div>
                  <div className="small">
                    {a?.masuk ? (
                      <>
                        <strong className="num">
                          {jam(a.masuk)} – {jam(a.pulang)}
                        </strong>
                        {a.masuk && a.pulang ? <span className="muted"> · {durasi(Math.round((a.pulang.getTime() - a.masuk.getTime()) / 60_000))}</span> : null}
                        {a.statusPulang === 'cepat' ? <span className="muted"> · pulang cepat {a.cepatMenit} m</span> : null}
                        {a.dikoreksiOleh ? <span className="muted"> · dikoreksi HR</span> : null}
                      </>
                    ) : (
                      <span className="muted">{s ? `Shift ${s.nama} ${s.mulai}–${s.selesai}` : '—'}</span>
                    )}
                  </div>
                  {badge}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="small muted" style={{ textAlign: 'center' }}>
        Ada yang salah? Sampaikan ke HR untuk dikoreksi.
      </p>
    </>
  );
}
