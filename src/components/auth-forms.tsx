'use client';

import { useFormSubmit } from '@/lib/use-form';
import { changePassword, passwordLogin, setujuiPrivasi, type AuthState } from '@/app/actions/session';
import { Errors } from './ui';

const INITIAL: AuthState = { ok: false, errors: [] };

export function LoginForm() {
  const { state, onSubmit, pending, ref } = useFormSubmit(passwordLogin, INITIAL);
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 12 }}>
      {/* placeholder=" " membuat label naik begitu kolom terisi (lihat .kolom). */}
      <div className="kolom">
        <input id="username" name="username" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder=" " required />
        <label htmlFor="username">Email</label>
      </div>
      <div className="kolom">
        <input id="password" name="password" type="password" autoComplete="current-password" placeholder=" " required />
        <label htmlFor="password">PIN atau password</label>
      </div>
      <Errors errors={state.errors} />
      <button className="btn sun" type="submit" disabled={pending}>
        {pending ? 'Memeriksa…' : 'Masuk'}
      </button>
      <details className="lupa">
        <summary>Lupa PIN atau password?</summary>
        <p>Minta HR meresetnya. Karyawan masuk dengan PIN 6 angka, HR dengan password.</p>
      </details>
    </form>
  );
}

export function ChangePasswordForm({ forced, pin }: { forced: boolean; pin: boolean }) {
  const { state, onSubmit, pending, ref } = useFormSubmit(changePassword, INITIAL);
  const label = pin ? 'PIN' : 'password';
  const numeric = pin ? ({ inputMode: 'numeric', pattern: '\\d{6}', maxLength: 6, minLength: 6 } as const) : ({ minLength: 8 } as const);
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 12 }}>
      <div className="field">
        <label htmlFor="current">{forced ? `${pin ? 'PIN' : 'Password'} sementara` : `${pin ? 'PIN' : 'Password'} saat ini`}</label>
        <input id="current" name="current" type="password" className="input" autoComplete="current-password" required {...(pin ? { inputMode: 'numeric' } : {})} />
      </div>
      <div className="field">
        <label htmlFor="next">{pin ? 'PIN' : 'Password'} baru</label>
        <input id="next" name="next" type="password" className="input" autoComplete="new-password" required {...numeric} />
        <span className="small muted">{pin ? '6 angka, bukan angka sama/berurutan (mis. 111111, 123456).' : 'Minimal 8 karakter, berisi huruf dan angka.'}</span>
      </div>
      <div className="field">
        <label htmlFor="confirm">Ulangi {label} baru</label>
        <input id="confirm" name="confirm" type="password" className="input" autoComplete="new-password" required {...numeric} />
      </div>
      {state.ok && state.message ? (
        <div className="alert good" role="status">
          {state.message}
        </div>
      ) : (
        <Errors errors={state.errors} />
      )}
      <button className="btn primary block" type="submit" disabled={pending}>
        {pending ? 'Menyimpan…' : `Simpan ${label}`}
      </button>
    </form>
  );
}

export function ConsentForm() {
  const { state, onSubmit, pending, ref } = useFormSubmit(setujuiPrivasi, INITIAL);
  return (
    <form ref={ref} onSubmit={onSubmit} className="stack" style={{ gap: 12 }}>
      <label className="check">
        <input type="checkbox" name="setuju" value="ya" required />
        <span>Saya sudah membaca pemberitahuan di atas dan menyetujui pemrosesan lokasi saat absen, foto selfie, dan jam kehadiran saya untuk tujuan tersebut.</span>
      </label>
      <Errors errors={state.errors} />
      <button className="btn primary block" type="submit" disabled={pending}>
        {pending ? 'Menyimpan…' : 'Setuju dan lanjut'}
      </button>
    </form>
  );
}
