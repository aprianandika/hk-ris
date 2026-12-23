import Link from 'next/link';
import { pengecualianAntara } from '@/lib/db/repo';
import { konteksJadwal } from '@/lib/hadir/data';
import { addDays, HARI_PENDEK, isIsoDate, mondayOf, now, shortDate, weekday, wibDate } from '@/lib/hadir/waktu';
import { shiftEfektif } from '@/lib/hadir/aturan';
import { requirePermission } from '@/lib/session';
import { JadwalCell } from '@/components/hr-forms';
import { PageHead } from '@/components/ui';

export const metadata = { title: 'Jadwal' };

export default async function JadwalPage({ searchParams }: { searchParams: Promise<{ minggu?: string }> }) {
  await requirePermission('hr.lihat');
  const hariIni = wibDate(now());
  const sp = await searchParams;
  const senin = mondayOf(sp.minggu && isIsoDate(sp.minggu) ? sp.minggu : hariIni);
  const hari = Array.from({ length: 7 }, (_, i) => addDays(senin, i));
  const [ctx, ex] = await Promise.all([konteksJadwal(hari[0]!, hari[6]!), pengecualianAntara(hari[0]!, hari[6]!)]);
  const opsi = ctx.shifts.map((s) => ({ id: s.id, nama: s.nama, mulai: s.mulai, selesai: s.selesai, aktif: s.aktif }));
  return (
    <>
      <PageHead
        crumbs="HR · Data"
        title="Jadwal mingguan"
        lead="Setiap karyawan punya libur mingguan (atur di menu Karyawan). Di hari kerja, shift dibaca otomatis dari jam absen. Ubah sel untuk menukar hari libur atau memberi rencana shift; tersimpan otomatis."
        actions={
          <>
            <Link className="btn small" href={`/hr/jadwal?minggu=${addDays(senin, -7)}`}>
              ‹ Minggu lalu
            </Link>
            <Link className="btn small" href="/hr/jadwal">
              Minggu ini
            </Link>
            <Link className="btn small" href={`/hr/jadwal?minggu=${addDays(senin, 7)}`}>
              Minggu depan ›
            </Link>
          </>
        }
      />
      <div className="card">
        <div className="table-wrap">
          <table className="table sched">
            <thead>
              <tr>
                <th>Karyawan</th>
                {hari.map((t) => (
                  <th key={t} className={t === hariIni ? 'today' : undefined} style={{ textAlign: 'center' }}>
                    {HARI_PENDEK[weekday(t)]}
                    <div className="small muted">{shortDate(t)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ctx.karyawan.map((k) => (
                <tr key={k.id}>
                  <td>
                    <strong className="small">{k.nama}</strong>
                    <div className="small muted">{k.jabatan}</div>
                  </td>
                  {hari.map((t) => {
                    const bawaan = shiftEfektif(k, t, undefined, ctx.shiftById);
                    const e = ex.get(k.id);
                    const nilai = e?.has(t) ? (e.get(t) === null ? 'libur' : String(e.get(t))) : 'bawaan';
                    const sebelumMasuk = t < k.tglMasuk;
                    return (
                      <td key={t} className={t === hariIni ? 'today' : undefined}>
                        {sebelumMasuk ? (
                          <span className="small muted">belum masuk</span>
                        ) : (
                          <JadwalCell
                            empId={k.id}
                            tanggal={t}
                            nilai={nilai}
                            bawaanLabel={!bawaan ? 'Libur' : bawaan === 'bebas' ? 'Masuk' : `${bawaan.nama} ${bawaan.mulai}`}
                            shifts={opsi}
                            label={`Jadwal ${k.nama} ${t}`}
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {ctx.karyawan.length === 0 ? <div className="empty">Belum ada karyawan aktif.</div> : null}
        <p className="legend">
          <span>
            <i style={{ background: 'var(--brand-soft)', border: '1px solid var(--brand)' }} />
            Diganti untuk tanggal itu
          </span>
          <span>
            <i style={{ background: '#f4ecdf' }} />
            Libur
          </span>
        </p>
      </div>
    </>
  );
}
