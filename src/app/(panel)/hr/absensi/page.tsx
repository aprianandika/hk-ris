import Link from 'next/link';
import { absenAntara, listKaryawan } from '@/lib/db/repo';
import { isIsoDate, isMonth, longDate, monthDates, monthLabel, now, shortDate, wibDate, wibTime, HARI_PENDEK, weekday } from '@/lib/hadir/waktu';
import { jam, meter } from '@/lib/format';
import { requirePermission } from '@/lib/session';
import { KoreksiForm } from '@/components/hr-forms';
import { Badge, PageHead } from '@/components/ui';

export const metadata = { title: 'Data absensi' };

export default async function AbsensiPage({ searchParams }: { searchParams: Promise<{ tanggal?: string; bulan?: string; karyawan?: string }> }) {
  await requirePermission('hr.lihat');
  const hariIni = wibDate(now());
  const sp = await searchParams;
  const empId = sp.karyawan && /^\d+$/.test(sp.karyawan) ? Number(sp.karyawan) : undefined;
  const tanggal = sp.tanggal && isIsoDate(sp.tanggal) ? sp.tanggal : undefined;
  const bulan = !tanggal && sp.bulan && isMonth(sp.bulan) ? sp.bulan : undefined;
  let dari: string;
  let sampai: string;
  let judul: string;
  if (tanggal) {
    dari = sampai = tanggal;
    judul = longDate(tanggal);
  } else if (bulan || empId) {
    const b = bulan ?? hariIni.slice(0, 7);
    const t = monthDates(b);
    dari = t[0]!;
    sampai = t[t.length - 1]!;
    judul = monthLabel(b);
  } else {
    dari = sampai = hariIni;
    judul = `Hari ini, ${longDate(hariIni)}`;
  }
  const [karyawan, absen] = await Promise.all([listKaryawan({ termasukNonaktif: true }), absenAntara(dari, sampai, empId)]);
  const nama = new Map(karyawan.map((k) => [k.id, k]));
  const rows = [...absen].sort((a, b) => (a.tanggal === b.tanggal ? (nama.get(a.karyawanId)?.nama ?? '').localeCompare(nama.get(b.karyawanId)?.nama ?? '') : b.tanggal.localeCompare(a.tanggal)));
  const terpilih = empId ? nama.get(empId) : undefined;

  return (
    <>
      <PageHead crumbs="HR · Kehadiran" title="Data absensi" lead={`${judul}${terpilih ? ` · ${terpilih.nama}` : ''} · ${rows.length} catatan`} />
      <div className="stack">
        <form className="card no-print" method="get">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="f-emp">Karyawan</label>
              <select id="f-emp" name="karyawan" className="input" defaultValue={empId ?? ''}>
                <option value="">Semua</option>
                {karyawan.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                    {k.aktif ? '' : ' (nonaktif)'}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="f-tgl">Tanggal</label>
              <input id="f-tgl" name="tanggal" type="date" className="input" defaultValue={tanggal ?? ''} max={hariIni} />
            </div>
            <div className="field">
              <label htmlFor="f-bln">atau bulan</label>
              <input id="f-bln" name="bulan" type="month" className="input" defaultValue={bulan ?? ''} max={hariIni.slice(0, 7)} />
            </div>
            <div className="row">
              <button className="btn primary" type="submit">
                Tampilkan
              </button>
              <Link className="btn" href="/hr/absensi">
                Reset
              </Link>
            </div>
          </div>
        </form>

        <div className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Karyawan</th>
                  <th>Shift</th>
                  <th className="num">Masuk</th>
                  <th className="num">Pulang</th>
                  <th>Status</th>
                  <th className="num">Jarak</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const k = nama.get(a.karyawanId);
                  return (
                    <tr key={a.id}>
                      <td className="nowrap small">
                        {HARI_PENDEK[weekday(a.tanggal)]}, {shortDate(a.tanggal)}
                      </td>
                      <td>
                        <strong>{k?.nama ?? `#${a.karyawanId}`}</strong>
                        <div className="small muted">{k?.jabatan}</div>
                      </td>
                      <td className="small">{a.shiftNama ? `${a.shiftNama} ${a.shiftMulai}–${a.shiftSelesai}` : <span className="muted">Libur</span>}</td>
                      <td className="num">{jam(a.masuk)}</td>
                      <td className="num">{jam(a.pulang)}</td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          {a.statusMasuk === 'telat' ? <Badge tone="warn">Telat {a.telatMenit} m</Badge> : null}
                          {a.statusMasuk === 'tepat' ? <Badge tone="good">Tepat</Badge> : null}
                          {a.statusMasuk === 'libur' ? <Badge tone="info">Hari libur</Badge> : null}
                          {a.statusPulang === 'cepat' ? <Badge tone="warn">Pulang cepat {a.cepatMenit} m</Badge> : null}
                          {a.masuk && !a.pulang && a.tanggal < hariIni ? <Badge tone="bad">Tidak absen pulang</Badge> : null}
                          {a.dikoreksiOleh ? <Badge tone="info">Dikoreksi</Badge> : null}
                        </div>
                      </td>
                      <td className="num small">
                        {meter(a.masukJarakM)}
                        {a.masukAkurasiM !== null ? <div className="muted">±{a.masukAkurasiM} m</div> : null}
                      </td>
                      <td className="right">
                        <Link href={`/hr/absensi/${a.id}`} className="small">
                          Detail
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length === 0 ? <div className="empty">Tidak ada catatan absensi untuk filter ini.</div> : null}
        </div>

        <div className="card" id="koreksi">
          <h2>Catat / koreksi absensi</h2>
          <p className="small muted">
            Untuk karyawan yang lupa absen, HP bermasalah, atau jam yang salah. Status telat/pulang cepat dihitung ulang dari shift. Koreksi tercatat
            di log audit beserta alasannya. Diperbarui {wibTime(now())} WIB.
          </p>
          <KoreksiForm
            karyawan={karyawan.filter((k) => k.aktif).map((k) => ({ id: k.id, nama: k.nama }))}
            awal={{ empId, tanggal: tanggal ?? hariIni, maxTanggal: hariIni }}
          />
        </div>
      </div>
    </>
  );
}
