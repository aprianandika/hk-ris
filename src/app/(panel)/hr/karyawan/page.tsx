import { resetPin, setAktifKaryawan } from '@/app/actions/hr';
import { listKaryawan, listShifts } from '@/lib/db/repo';
import { HARI_LIBUR_LABEL } from '@/lib/format';
import { now, shortDate, wibDate } from '@/lib/hadir/waktu';
import { requirePermission } from '@/lib/session';
import Link from 'next/link';
import { EditKaryawan, KaryawanForm, MiniAction } from '@/components/hr-forms';
import { Badge, PageHead } from '@/components/ui';

export const metadata = { title: 'Karyawan' };

export default async function KaryawanPage() {
  await requirePermission('hr.lihat');
  const [karyawan, shifts] = await Promise.all([listKaryawan({ termasukNonaktif: true }), listShifts()]);
  const shiftBy = new Map(shifts.map((s) => [s.id, s]));
  const opsi = shifts.map((s) => ({ id: s.id, nama: s.nama, mulai: s.mulai, selesai: s.selesai, aktif: s.aktif }));
  const aktif = karyawan.filter((k) => k.aktif).length;
  return (
    <>
      <PageHead crumbs="HR · Data" title="Karyawan" lead={`${aktif} aktif · ${karyawan.length - aktif} nonaktif. NIK dipakai sebagai login karyawan; PIN dibuat otomatis.`}
        actions={
          <Link className="btn sun" href="/hr/karyawan/impor">
            Impor dari template Excel
          </Link>
        }
      />
      <div className="stack">
        <details className="card">
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>+ Tambah karyawan</summary>
          <div style={{ marginTop: 14 }}>
            <KaryawanForm
              awal={{ nik: '', nama: '', jabatan: '', noHp: '', tglMasuk: wibDate(now()), shiftBawaanId: shifts.find((s) => s.aktif)?.id ?? null, hariLibur: 2 }}
              shifts={opsi}
            />
          </div>
        </details>

        <div className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Karyawan</th>
                  <th>NIK</th>
                  <th>Shift bawaan</th>
                  <th>Libur</th>
                  <th>Mulai kerja</th>
                  <th>Akun</th>
                  <th className="no-print" />
                </tr>
              </thead>
              <tbody>
                {karyawan.map((k) => {
                  const s = k.shiftBawaanId ? shiftBy.get(k.shiftBawaanId) : undefined;
                  return (
                    <tr key={k.id} style={k.aktif ? undefined : { opacity: 0.6 }}>
                      <td>
                        <strong>{k.nama}</strong>
                        <div className="small muted">
                          {k.jabatan}
                          {k.noHp ? ` · ${k.noHp}` : ''}
                        </div>
                        <EditKaryawan
                          awal={{ id: k.id, nik: k.nik, nama: k.nama, jabatan: k.jabatan, noHp: k.noHp ?? '', tglMasuk: k.tglMasuk, shiftBawaanId: k.shiftBawaanId, hariLibur: k.hariLibur }}
                          shifts={opsi}
                        />
                      </td>
                      <td className="mono">{k.nik}</td>
                      <td className="small">{s ? `${s.nama} ${s.mulai}–${s.selesai}` : <Badge tone="warn">Belum diatur</Badge>}</td>
                      <td className="small">{HARI_LIBUR_LABEL(k.hariLibur)}</td>
                      <td className="small nowrap">{shortDate(k.tglMasuk)} {k.tglMasuk.slice(0, 4)}</td>
                      <td>
                        {!k.aktif ? <Badge tone="neutral">Nonaktif</Badge> : k.pinSementara ? <Badge tone="warn">PIN sementara</Badge> : <Badge tone="good">Aktif</Badge>}
                      </td>
                      <td className="no-print">
                        <div className="stack" style={{ gap: 6, alignItems: 'flex-start' }}>
                          {k.aktif ? (
                            <MiniAction action={resetPin} fields={{ id: k.id }} label="Reset PIN" confirm={`Reset PIN ${k.nama}? PIN lama tidak berlaku lagi.`} />
                          ) : null}
                          <MiniAction
                            action={setAktifKaryawan}
                            fields={{ id: k.id, aktif: k.aktif ? '0' : '1' }}
                            label={k.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                            tone={k.aktif ? 'danger' : ''}
                            confirm={k.aktif ? `Nonaktifkan ${k.nama}? Akun loginnya dikunci; data absensi tetap tersimpan.` : undefined}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {karyawan.length === 0 ? <div className="empty">Belum ada karyawan. Tambahkan lewat tombol di atas.</div> : null}
        </div>
      </div>
    </>
  );
}
