// Komponen dashboard bersama HR & Owner. Tidak pernah menampilkan foto atau koordinat:
// HR membuka detail (dengan foto) lewat tautan di Data absensi.

import Link from 'next/link';
import type { PapanHariIni, RekapBulan } from '@/lib/hadir/data';
import { STATUS_HARIAN_LABEL } from '@/lib/hadir/rekap';
import { durasi } from '@/lib/hadir/waktu';
import { jam, persen, STATUS_TONE } from '@/lib/format';
import { Badge, Kpi, Meter } from './ui';

export function KpiHariIni({ papan }: { papan: PapanHariIni }) {
  const h = papan.hitung;
  const terjadwal = papan.baris.filter((b) => b.shift).length;
  const masuk = h.hadir + h.telat;
  return (
    <div className="grid grid-6">
      <Kpi tone="accent" value={`${masuk}/${terjadwal}`} label="Hadir dari yang terjadwal" />
      <Kpi tone="sun" value={h.telat} label="Telat" />
      <Kpi tone={h.belum_absen ? 'bad' : undefined} value={h.belum_absen} label="Belum absen (shift sudah mulai)" />
      <Kpi value={h.belum_mulai} label="Shift belum mulai" />
      <Kpi value={h.izin + h.sakit + h.cuti} label="Izin / sakit / cuti" />
      <Kpi value={h.libur + h.masuk_libur} label={`Libur${h.masuk_libur ? ` (${h.masuk_libur} tetap masuk)` : ''}`} />
    </div>
  );
}

export function TabelHariIni({ papan, linkHr }: { papan: PapanHariIni; linkHr?: boolean }) {
  if (papan.baris.length === 0) return <div className="empty">Belum ada karyawan aktif.</div>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Karyawan</th>
            <th>Shift</th>
            <th>Status</th>
            <th className="num">Masuk</th>
            <th className="num">Pulang</th>
            {linkHr ? <th className="no-print" /> : null}
          </tr>
        </thead>
        <tbody>
          {papan.baris.map((b) => (
            <tr key={b.karyawan.id}>
              <td>
                <strong>{b.karyawan.nama}</strong>
                <div className="small muted">{b.karyawan.jabatan}</div>
              </td>
              <td className="small">{b.shift ? `${b.shift.nama} ${b.shift.mulai}–${b.shift.selesai}` : <span className="muted">Libur</span>}</td>
              <td>
                <Badge tone={STATUS_TONE[b.status]}>
                  {STATUS_HARIAN_LABEL[b.status]}
                  {b.status === 'telat' && b.absen ? ` ${b.absen.telatMenit} m` : ''}
                </Badge>
              </td>
              <td className="num">{jam(b.absen?.masuk)}</td>
              <td className="num">
                {jam(b.absen?.pulang)}
                {b.absen?.statusPulang === 'cepat' ? <div className="small muted">cepat {b.absen.cepatMenit} m</div> : null}
              </td>
              {linkHr ? (
                <td className="no-print right">
                  {b.absen ? (
                    <Link href={`/hr/absensi/${b.absen.id}`} className="small">
                      Detail
                    </Link>
                  ) : (
                    <Link href={`/hr/absensi?karyawan=${b.karyawan.id}&tanggal=${papan.tanggal}#koreksi`} className="small">
                      Catat
                    </Link>
                  )}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Batang harian: tinggi = % hadir dari terjadwal; bagian kuning = telat. */
export function GrafikHarian({ rekap }: { rekap: RekapBulan }) {
  const hari = rekap.perHari;
  return (
    <figure style={{ margin: 0 }}>
      <div className="bars" role="img" aria-label="Persentase kehadiran per hari">
        {hari.map((h) => {
          const off = h.terjadwal === 0;
          const tepat = off ? 0 : ((h.hadir - h.telat) / h.terjadwal) * 100;
          const telat = off ? 0 : (h.telat / h.terjadwal) * 100;
          return (
            <div
              key={h.tanggal}
              className={`b${off ? ' off' : ''}`}
              title={off ? `${h.tanggal}: tidak ada jadwal/belum dinilai` : `${h.tanggal}: hadir ${h.hadir}/${h.terjadwal}, telat ${h.telat}, tanpa keterangan ${h.alpa}, izin ${h.izin}`}
            >
              {off ? null : (
                <>
                  <i className="late" style={{ height: `${telat}%` }} />
                  <i style={{ height: `${tepat}%` }} />
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="bars-x" aria-hidden>
        {hari.map((h) => {
          const d = Number(h.tanggal.slice(8, 10));
          return <span key={h.tanggal}>{d === 1 || d % 5 === 0 ? d : ''}</span>;
        })}
      </div>
      <figcaption className="legend">
        <span>
          <i style={{ background: 'var(--brand)' }} />
          Hadir tepat waktu
        </span>
        <span>
          <i style={{ background: 'var(--sun)' }} />
          Hadir telat
        </span>
        <span>
          <i style={{ background: '#ece9df' }} />
          Tidak hadir / izin
        </span>
      </figcaption>
    </figure>
  );
}

export function TabelRekap({ rekap, linkHr }: { rekap: RekapBulan; linkHr?: boolean }) {
  if (rekap.karyawan.length === 0) return <div className="empty">Belum ada data karyawan untuk bulan ini.</div>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Karyawan</th>
            <th className="num">Terjadwal</th>
            <th className="num">Hadir</th>
            <th className="num">Telat</th>
            <th className="num">Pulang cepat</th>
            <th className="num">Tanpa ket.</th>
            <th className="num">Izin/sakit/cuti</th>
            <th className="num">Lupa pulang</th>
            <th className="num">Jam kerja</th>
            <th>Kehadiran</th>
          </tr>
        </thead>
        <tbody>
          {rekap.karyawan.map((k) => {
            const r = rekap.perKaryawan.get(k.id)!;
            return (
              <tr key={k.id}>
                <td>
                  {linkHr ? <Link href={`/hr/absensi?karyawan=${k.id}&bulan=${rekap.bulan}`}>{k.nama}</Link> : <strong>{k.nama}</strong>}
                  <div className="small muted">
                    {k.jabatan}
                    {k.aktif ? '' : ' · nonaktif'}
                  </div>
                </td>
                <td className="num">{r.terjadwal}</td>
                <td className="num">{r.hadir}</td>
                <td className="num">
                  {r.telat}
                  {r.telat ? <div className="small muted">{durasi(r.telatMenit)}</div> : null}
                </td>
                <td className="num">{r.pulangCepat}</td>
                <td className="num" style={r.alpa ? { color: 'var(--bad)', fontWeight: 700 } : undefined}>
                  {r.alpa}
                </td>
                <td className="num">
                  {r.izin}/{r.sakit}/{r.cuti}
                </td>
                <td className="num">{r.tanpaPulang}</td>
                <td className="num nowrap">{durasi(r.menitKerja)}</td>
                <td>
                  <div className="row" style={{ flexWrap: 'nowrap' }}>
                    <Meter value={r.persenHadir} />
                    <span className="small num">{persen(r.persenHadir)}</span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th>Total</th>
            <th className="num">{rekap.total.terjadwal}</th>
            <th className="num">{rekap.total.hadir}</th>
            <th className="num">{rekap.total.telat}</th>
            <th className="num">{rekap.total.pulangCepat}</th>
            <th className="num">{rekap.total.alpa}</th>
            <th className="num">
              {rekap.total.izin}/{rekap.total.sakit}/{rekap.total.cuti}
            </th>
            <th className="num">{rekap.total.tanpaPulang}</th>
            <th className="num nowrap">{durasi(rekap.total.menitKerja)}</th>
            <th>{persen(rekap.total.persenHadir)}</th>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function PilihBulan({ bulan, href, maks }: { bulan: string; href: (b: string) => string; maks: string }) {
  const [y, m] = bulan.split('-').map(Number) as [number, number];
  const prev = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}`;
  const next = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}`;
  return (
    <div className="row no-print">
      <Link className="btn small" href={href(prev)} aria-label="Bulan sebelumnya">
        ‹
      </Link>
      <form className="row" action="" method="get">
        <input type="month" name="bulan" defaultValue={bulan} max={maks} className="input" style={{ padding: '4px 8px' }} aria-label="Pilih bulan" />
        <button className="btn small" type="submit">
          Tampilkan
        </button>
      </form>
      {next <= maks ? (
        <Link className="btn small" href={href(next)} aria-label="Bulan berikutnya">
          ›
        </Link>
      ) : null}
    </div>
  );
}
