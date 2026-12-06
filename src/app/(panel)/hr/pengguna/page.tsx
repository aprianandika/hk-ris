import { resetPassword, setAktifPengguna } from '@/app/actions/hr';
import { allUsers } from '@/lib/db/auth';
import { requirePermission } from '@/lib/session';
import { ROLE_LABEL } from '@/lib/types';
import { MiniAction, PenggunaForm } from '@/components/hr-forms';
import { Badge, PageHead } from '@/components/ui';

export const metadata = { title: 'Akun HR & Owner' };

export default async function PenggunaPage() {
  const me = await requirePermission('pengguna.kelola');
  const users = (await allUsers()).filter((u) => u.role !== 'karyawan');
  return (
    <>
      <PageHead crumbs="HR · Pengaturan" title="Akun HR & Owner" lead="Khusus Admin HR. HR biasa tidak bisa membuka halaman ini. Akun karyawan dikelola di menu Karyawan (login NIK + PIN)." />
      <div className="stack">
        <div className="card">
          <h2>Buat akun</h2>
          <PenggunaForm />
        </div>
        <div className="card">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Username</th>
                  <th>Peran</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.name}</strong>
                      <div className="small muted">{u.title}</div>
                    </td>
                    <td className="mono">{u.username}</td>
                    <td>{ROLE_LABEL[u.role]}</td>
                    <td>{!u.active ? <Badge>Nonaktif</Badge> : u.mustChangePassword ? <Badge tone="warn">Password sementara</Badge> : <Badge tone="good">Aktif</Badge>}</td>
                    <td>
                      {u.id === me.id || u.role === 'admin' ? (
                        <span className="small muted">{u.id === me.id ? 'Akun Anda' : 'Admin HR'}</span>
                      ) : (
                        <div className="row" style={{ alignItems: 'flex-start' }}>
                          <MiniAction action={resetPassword} fields={{ id: u.id }} label="Reset password" confirm={`Reset password ${u.name}?`} />
                          <MiniAction
                            action={setAktifPengguna}
                            fields={{ id: u.id, aktif: u.active ? '0' : '1' }}
                            label={u.active ? 'Nonaktifkan' : 'Aktifkan'}
                            tone={u.active ? 'danger' : ''}
                            confirm={u.active ? `Nonaktifkan ${u.name}?` : undefined}
                          />
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
