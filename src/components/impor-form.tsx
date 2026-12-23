'use client';

import { imporData } from '@/app/actions/impor';
import { IMPOR_AWAL } from '@/lib/impor/state';
import { useFormSubmit } from '@/lib/use-form';
import { Errors } from './ui';

export function ImporForm() {
  const { state, onSubmit, pending, ref } = useFormSubmit(imporData, IMPOR_AWAL, { resetOnSuccess: true });
  return (
    <div className="stack">
      <form ref={ref} onSubmit={onSubmit} className="card stack no-print" style={{ gap: 12 }}>
        <h2 style={{ margin: 0 }}>2. Unggah file yang sudah diisi</h2>
        <div className="field">
          <label htmlFor="impor-file">File template (.xlsx)</label>
          <input id="impor-file" name="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="input" required />
        </div>
        <Errors errors={state.errors} />
        <div>
          <button className="btn primary" type="submit" disabled={pending}>
            {pending ? 'Memeriksa & menyimpan…' : 'Periksa & impor'}
          </button>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          Seluruh file diperiksa dulu. Bila ada satu kesalahan, tidak ada data yang disimpan. NIK yang sudah ada dilewati, jadi file yang sama aman
          diunggah ulang.
        </p>
      </form>

      {state.ok ? (
        <>
          <div className="alert good no-print" role="status">
            <strong>{state.message}</strong>
            <ul>
              {state.ringkasan?.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          {state.kredensial && state.kredensial.length > 0 ? (
            <div className="card">
              <div className="spread no-print" style={{ marginBottom: 12 }}>
                <h2 style={{ margin: 0 }}>Lembar PIN / password sementara</h2>
                <button type="button" className="btn primary" onClick={() => window.print()}>
                  Cetak lembar
                </button>
              </div>
              <div className="alert warn no-print" style={{ marginBottom: 12 }}>
                Hanya ditampilkan <strong>sekali</strong>. Cetak atau catat sekarang, bagikan langsung ke orangnya (jangan lewat grup chat). Wajib diganti saat login
                pertama. Bila hilang: menu Karyawan → Reset PIN (akun HR: Superadmin → Akun HR → Reset password).
              </div>
              <div className="cred-grid">
                {state.kredensial.map((k) => (
                  <div className="cred" key={k.login}>
                    <div className="small muted">HK-RIS · Hutan Kertas · {k.peran}</div>
                    <strong>{k.nama}</strong>
                    <div className="small">
                      Login: <span className="mono">{k.login}</span>
                    </div>
                    <div className="small">
                      {k.peran === 'Karyawan' ? 'PIN' : 'Password'} sementara: <strong className="mono">{k.rahasia}</strong>
                    </div>
                    <div className="small muted">Ganti saat login pertama. Jangan dibagikan.</div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
