// Komponen dashboard bersama HR & Owner. Tidak pernah menampilkan foto atau koordinat:
// HR membuka detail (dengan foto) lewat tautan di Data absensi.

import Link from 'next/link';
import type { PapanHariIni, RekapBulan } from '@/lib/hadir/data';
import { STATUS_HARIAN_LABEL } from '@/lib/hadir/rekap';
import { durasi, shortDate, wibTime } from '@/lib/hadir/waktu';
import { persen, STATUS_TONE } from '@/lib/format';
import { Icon } from './nav-icons';
import { Angka, Avatar, Badge, Cap, Kpi, Meter } from './ui';

export function KpiHariIni({ papan }: { papan: PapanHariIni }) {
  const h = papan.hitung;
  const izin = h.izin + h.sakit + h.cuti;
  return (
    <div className="grid grid-4">
      <Kpi ikon="masuk" value={h.hadir + h.telat + h.masuk_libur} label={h.masuk_libur ? `Sudah masuk, ${h.masuk_libur} lembur` : 'Sudah masuk'} />
      <Kpi ikon="clock" warna="warn" value={h.telat} label="Telat" />
      <Kpi ikon="user" warna="bad" tone={h.belum_absen ? 'bad' : undefined} value={h.belum_absen} label="Belum absen" />
      <Kpi ikon="leaf" warna="info" value={h.libur + izin} label={izin ? `Libur, termasuk ${izin} izin` : 'Libur'} />
    </div>
  );
}

export interface LupaPulang {
  karyawanId: number;
  nama: string;
  tanggal: string;
  masuk: Date;
}

/** Yang perlu dikerjakan HR sekarang: belum absen hari ini dan lupa absen pulang di hari sebelumnya. */
export function PerluDitindak({ papan, lupa }: { papan: PapanHariIni; lupa: LupaPulang[] }) {
  const belum = papan.baris.filter((b) => b.status === 'belum_absen');
  const isi = [
    ...(belum.length
      ? [
          {
            key: 'belum',
            ikon: 'user' as const,
            tone: 'bad',
            judul: `${belum.length} orang belum absen`,
            ket: belum.slice(0, 3).map((b) => b.karyawan.nama).join(', ') + (belum.length > 3 ? `, dan ${belum.length - 3} lainnya` : ''),
            href: '#karyawan-hari-ini',
            aksi: 'Lihat',
          },
        ]
      : []),
    ...lupa.map((l) => ({
      key: `l${l.karyawanId}${l.tanggal}`,
      ikon: 'keluar' as const,
      tone: 'warn',
      judul: l.nama,
      ket: `Lupa pulang ${shortDate(l.tanggal)}, masuk ${wibTime(l.masuk)}`,
      href: `/hr/absensi?karyawan=${l.karyawanId}&tanggal=${l.tanggal}#koreksi`,
      aksi: 'Isi jam',
    })),
  ];
  if (isi.length === 0) return <p className="muted" style={{ margin: 0 }}>{papan.hitung.belum_mulai ? `Belum ada. ${papan.hitung.belum_mulai} orang menunggu shiftnya mulai.` : 'Tidak ada. Semua absen sudah lengkap.'}</p>;
  return (
    <>
      <ul className="tindak">
        {isi.slice(0, 6).map((i) => (
          <li key={i.key}>
            <span className={`ubin kecil ${i.tone}`}>
              <Icon name={i.ikon} />
            </span>
            <div>
              <strong>{i.judul}</strong>
              <div className="small muted">{i.ket}</div>
            </div>
            <Link href={i.href} className="small">
              {i.aksi}
            </Link>
          </li>
        ))}
      </ul>
      {isi.length > 6 ? <p className="small muted" style={{ margin: '8px 0 0' }}>dan {isi.length - 6} lainnya</p> : null}
      {papan.hitung.belum_mulai ? <p className="small muted" style={{ margin: '8px 0 0' }}>{papan.hitung.belum_mulai} orang lagi menunggu shiftnya mulai.</p> : null}
    </>
  );
}

export function TabelHariIni({ papan, linkHr }: { papan: PapanHariIni; linkHr?: boolean }) {
  if (papan.baris.length === 0) return <div className="empty">Belum ada karyawan aktif.</div>;
  return (
    <div className="table-wrap">
      <table className="table tumpuk">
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
              <td className="t-nama">
                <div className="orang">
                  <Avatar nama={b.karyawan.nama} foto={b.karyawan.foto} />
                  <div>
                    <strong>{b.karyawan.nama}</strong>
                    <div className="small muted">{b.karyawan.jabatan}</div>
                  </div>
                </div>
              </td>
              <td className="small t-info">{b.absen?.shiftNama ? `${b.absen.shiftNama} ${b.absen.shiftMulai}–${b.absen.shiftSelesai}` : <span className="muted">{!b.jadwal ? 'Libur' : b.jadwal === 'bebas' ? 'Ikut jam absen' : `${b.jadwal.nama} ${b.jadwal.mulai}–${b.jadwal.selesai}`}</span>}</td>
              <td className="t-status">
                <Badge tone={STATUS_TONE[b.status]}>
                  {STATUS_HARIAN_LABEL[b.status]}
                  {b.status === 'telat' && b.absen ? ` ${durasi(b.absen.telatMenit)}` : ''}
                </Badge>
              </td>
              <td className="num t-jam"><Cap d={b.absen?.masuk} /></td>
              <td className="num t-jam t-pulang">
                <Cap d={b.absen?.pulang} />
                {b.absen?.statusPulang === 'long' ? <div className="small muted">long shift</div> : null}
                {b.absen?.statusPulang === 'cepat' ? <div className="small muted">cepat {durasi(b.absen.cepatMenit)}</div> : null}
              </td>
              {linkHr ? (
                <td className="no-print right t-aksi">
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
          <i style={{ background: '#eee3d2' }} />
          Tidak hadir atau izin
        </span>
      </figcaption>
    </figure>
  );
}

export function TabelRekap({ rekap, linkHr }: { rekap: RekapBulan; linkHr?: boolean }) {
  if (rekap.karyawan.length === 0) return <div className="empty">Belum ada data karyawan untuk bulan ini.</div>;
  return (
    <div className="table-wrap">
      <table className="table rekap">
        <thead>
          <tr>
            <th>Karyawan</th>
            <th className="num">Terjadwal</th>
            <th className="num">Hadir</th>
            <th className="num">Telat</th>
            <th className="num">Pulang cepat</th>
            <th className="num">Long shift</th>
            <th className="num">Lembur</th>
            <th className="num">Tanpa ket.</th>
            <th className="num">Izin, sakit, cuti</th>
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
                  <Angka n={r.telat} />
                  {r.telat ? <div className="small muted">{durasi(r.telatMenit)}</div> : null}
                </td>
                <td className="num"><Angka n={r.pulangCepat} /></td>
                <td className="num"><Angka n={r.longShift} /></td>
                <td className="num">
                  <Angka n={r.masukLibur} />
                  {r.masukLibur ? <div className="small muted">{durasi(r.lemburMenit)}</div> : null}
                </td>
                <td className="num" style={r.alpa ? { color: 'var(--bad)', fontWeight: 600 } : undefined}>
                  <Angka n={r.alpa} />
                </td>
                <td className="num">
                  <Angka n={r.izin + r.sakit + r.cuti} />
                  {r.izin + r.sakit + r.cuti ? (
                    <div className="small muted">{[r.izin && `${r.izin} izin`, r.sakit && `${r.sakit} sakit`, r.cuti && `${r.cuti} cuti`].filter(Boolean).join(', ')}</div>
                  ) : null}
                </td>
                <td className="num"><Angka n={r.tanpaPulang} /></td>
                <td className={`num nowrap${r.menitKerja ? '' : ' nol'}`}>{durasi(r.menitKerja)}</td>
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
            <th className="num">{rekap.total.longShift}</th>
            <th className="num">{rekap.total.masukLibur}</th>
            <th className="num">{rekap.total.alpa}</th>
            <th className="num">{rekap.total.izin + rekap.total.sakit + rekap.total.cuti}</th>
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
