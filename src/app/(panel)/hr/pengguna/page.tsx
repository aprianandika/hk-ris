import Link from 'next/link';
import { cabutHr, resetPassword, setAktifPengguna } from '@/app/actions/hr';
import { allUsers } from '@/lib/db/auth';
import { listKaryawan } from '@/lib/db/repo';
import { requirePermission } from '@/lib/session';
import { ROLE_LABEL } from '@/lib/types';
import { JadikanHrForm, MiniAction, TambahOwnerForm } from '@/components/hr-forms';
import { Badge, PageHead } from '@/components/ui';

export const metadata = { title: 'Akun HR & owner' };

export default async function PenggunaPage() {
  const me = await requirePermission('pengguna.kelola');
  const [semua, karyawan] = await Promise.all([allUsers(), listKaryawan({ termasukNonaktif: true })]);
  const users = semua.filter((u) => u.role !== 'karyawan');
  const byUser = new Map(karyawan.filter((k) => k.userId).map((k) => [k.userId, k]));
  const calon = karyawan.filter((k) => k.aktif && k.userId && !k.hr).map(({ id, email, nama, jabatan }) => ({ id, email, nama, jabatan }));
  return (
    <>
      <PageHead crumbs="HR · Pengaturan" title="Akun HR & owner" lead="Khusus Superadmin. HR absen dan memantau karyawan. Owner hanya melihat ringkasan di aplikasi owner." />
      <div className="stack">
        <div className="card">
          <h2>Tambah HR</h2>
          <p className="small muted">
            Pilih karyawan yang akan diberi akses HR. Belum ada di daftar? Tambahkan dulu di <Link href="/hr/karyawan">Karyawan</Link>.
          </p>
          <JadikanHrForm karyawan={calon} />
        </div>
        <div className="card">
          <h2>Tambah owner</h2>
          <p className="small muted">Akun ini hanya untuk aplikasi owner: melihat penjualan dan kehadiran, tanpa foto selfie dan lokasi karyawan.</p>
          <TambahOwnerForm />
        </div>
        <div className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Email</th>
                  <th>Peran</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const k = byUser.get(u.id);
                  return (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.name}</strong>
                        <div className="small muted">
                          {u.title}
                          {k ? ` · ${k.nik}` : ''}
                        </div>
                      </td>
                      <td className="mono">{u.username}</td>
                      <td>
                        {ROLE_LABEL[u.role]}
                        {u.role === 'hr' && !k ? <div className="small muted">Belum terhubung ke data karyawan, tidak bisa absen</div> : null}
                      </td>
                      <td>{!u.active ? <Badge>Nonaktif</Badge> : u.mustChangePassword ? <Badge tone="warn">Password sementara</Badge> : <Badge tone="good">Aktif</Badge>}</td>
                      <td>
                        {u.id === me.id || u.role === 'admin' ? (
                          <span className="small muted">{u.id === me.id ? 'Akun Anda' : 'Superadmin'}</span>
                        ) : (
                          <div className="row" style={{ alignItems: 'flex-start' }}>
                            {u.role === 'hr' || u.role === 'owner' ? <MiniAction action={resetPassword} fields={{ id: u.id }} label="Reset password" confirm={`Reset password ${u.name}?`} /> : null}
                            {k?.hr && u.active ? (
                              <MiniAction
                                action={cabutHr}
                                fields={{ karyawanId: k.id }}
                                label="Cabut akses HR"
                                confirm={`Cabut akses HR ${u.name}? Ia kembali jadi karyawan biasa dengan PIN baru.`}
                              />
                            ) : null}
                            <MiniAction
                              action={setAktifPengguna}
                              fields={{ id: u.id, aktif: u.active ? '0' : '1' }}
                              label={u.active ? 'Nonaktifkan' : 'Aktifkan'}
                              tone={u.active ? 'danger' : ''}
                              confirm={u.active ? u.role === 'owner' ? `Nonaktifkan ${u.name}? Ia langsung keluar dari aplikasi owner.` : `Nonaktifkan ${u.name}? Ia tidak bisa login maupun absen.` : undefined}
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
