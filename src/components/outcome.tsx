'use client';

import type { FormState } from '@/lib/form-state';
import { Errors } from './ui';

/** Pesan hasil form: daftar error, atau pesan sukses (dengan password sementara bila ada). */
export function Outcome({ state }: { state: FormState }) {
  if (!state.ok) return <Errors errors={state.errors} />;
  if (!state.message) return null;
  return (
    <div className="alert good" role="status">
      {state.message}
      {state.temporary ? (
        <div style={{ marginTop: 6 }}>
          Login <span className="mono">{state.temporary.username}</span> · PIN/password sementara{' '}
          <strong className="mono">{state.temporary.password}</strong>
          <div className="small">Catat dan serahkan langsung ke orangnya sekarang; tidak ditampilkan lagi. Wajib diganti saat login pertama.</div>
        </div>
      ) : null}
    </div>
  );
}

/** Tombol kirim dengan konfirmasi browser; tanpa konfirmasi form tidak dikirim. */
export function ConfirmButton({ label, question, disabled, tone = 'danger' }: { label: string; question: string; disabled?: boolean; tone?: 'danger' | 'primary' | '' }) {
  return (
    <button
      className={`btn ${tone}`.trim()}
      type="submit"
      disabled={disabled}
      onClick={(e) => {
        if (!window.confirm(question)) e.preventDefault();
      }}
    >
      {label}
    </button>
  );
}
