import { resetPin, setAktifKaryawan } from '@/app/actions/hr';
import { listKaryawan, listShifts } from '@/lib/db/repo';
import { HARI_LIBUR_LABEL } from '@/lib/format';
import { now, shortDate, wibDate } from '@/lib/hadir/waktu';
import { can, requirePermission } from '@/lib/session';
import Link from 'next/link';
import { EditKaryawan, KaryawanForm, MiniAction } from '@/components/hr-forms';
import { Avatar, Badge, PageHead } from '@/components/ui';

export const metadata = { title: 'Karyawan' };

export default async function KaryawanPage() {
  const kelolaHr = can(await requirePermission('hr.lihat'), 'pengguna.kelola');
  const [karyawan, shifts] = await Promise.all([listKaryawan({ termasukNonaktif: true }), listShifts()]);
  const shiftBy = new Map(shifts.map((s) => [s.id, s]));
  const opsi = shifts.map((s) => ({ id: s.id, nama: s.nama, mulai: s.mulai, selesai: s.selesai, aktif: s.aktif }));
  const aktif = karyawan.filter((k) => k.aktif).length;
  return (
    <>
      <PageHead crumbs="HR · Data" title="Karyawan" lead={`${aktif} aktif · ${karyawan.length - aktif} nonaktif. Login memakai email @hutankertas.id; PIN dibuat otomatis.`}
        actions={
          <Link className="btn" href="/hr/karyawan/impor">
            Impor dari template Excel
          </Link>
        }
      />
      <div className="stack">
        <details className="card buka">
          <summary>Tambah karyawan</summary>
          <div style={{ marginTop: 16 }}>
            <KaryawanForm
              awal={{ nik: '', email: '', nama: '', jabatan: '', noHp: '', tglMasuk: wibDate(now()), shiftBawaanId: null, hariLibur: 2 }}
              shifts={opsi}
            />
          </div>
        </details>

        <div className="card">
          <div className="table-wrap">
            <table className="table tumpuk">
              <thead>
                <tr>
                  <th>Karyawan</th>
                  <th>NIK</th>
                  <th>Shift</th>
                  <th>Akun</th>
                  <th className="no-print" />
                </tr>
              </thead>
              <tbody>
                {karyawan.map((k) => {
                  const s = k.shiftBawaanId ? shiftBy.get(k.shiftBawaanId) : undefined;
                  return (
                    <tr key={k.id} style={k.aktif ? undefined : { opacity: 0.6 }}>
                      <td className="t-nama">
                        <div className="orang">
                        <Avatar nama={k.nama} foto={k.foto} />
                        <div>
                        <strong>{k.nama}</strong> {k.hr ? <Badge tone="accent">HR</Badge> : null}
                        <div className="small muted">
                          {k.jabatan}
                          {k.noHp ? ` · ${k.noHp}` : ''}
                        </div>
                        <div className="small muted">{k.email}</div>
                        </div>
                        </div>
                      </td>
                      <td className="small t-info">
                        {k.nik}
                        <div className="muted nowrap">Sejak {shortDate(k.tglMasuk)} {k.tglMasuk.slice(0, 4)}</div>
                      </td>
                      <td className="small t-info">
                        {s ? `${s.nama} ${s.mulai}–${s.selesai}` : 'Ikut jam absen'}
                        <div className="muted">{k.hariLibur === null ? 'Tanpa libur tetap' : `Libur ${HARI_LIBUR_LABEL(k.hariLibur)}`}</div>
                      </td>
                      <td className="t-status">
                        {!k.aktif ? <Badge tone="neutral">Nonaktif</Badge> : k.pinSementara ? <Badge tone="warn">{k.hr ? 'Password' : 'PIN'} sementara</Badge> : <Badge tone="good">Aktif</Badge>}
                      </td>
                      <td className="no-print t-penuh">
                        <div className="aksi">
                          <EditKaryawan
                            awal={{ id: k.id, nik: k.nik, email: k.email, nama: k.nama, jabatan: k.jabatan, noHp: k.noHp ?? '', tglMasuk: k.tglMasuk, shiftBawaanId: k.shiftBawaanId, hariLibur: k.hariLibur }}
                            shifts={opsi}
                          />
                          {k.aktif && !k.hr ? (
                            <MiniAction action={resetPin} fields={{ id: k.id }} label="Reset PIN" confirm={`Reset PIN ${k.nama}? PIN lama tidak berlaku lagi.`} />
                          ) : null}
                          {k.hr && !kelolaHr ? <span className="small muted">Dikelola Superadmin</span> : <MiniAction
                            action={setAktifKaryawan}
                            fields={{ id: k.id, aktif: k.aktif ? '0' : '1' }}
                            label={k.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                            tone={k.aktif ? 'danger' : ''}
                            confirm={k.aktif ? `Nonaktifkan ${k.nama}? Akun loginnya dikunci dan foto profilnya dihapus; data absensi tetap tersimpan.` : undefined}
                          />}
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
