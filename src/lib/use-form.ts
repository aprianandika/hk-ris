'use client';

import { startTransition, useActionState, useEffect, useRef } from 'react';

/**
 * Kirim form ke server action TANPA reset otomatis React 19 (`<form action>` mengosongkan semua
 * isian setelah submit, termasuk saat hasilnya error — pengguna harus mengetik ulang).
 * `resetOnSuccess`: kosongkan form hanya bila berhasil (mis. form tambah data).
 */
export function useFormSubmit<S extends { ok: boolean }>(action: (state: S, form: FormData) => Promise<S>, initial: S, opts: { resetOnSuccess?: boolean } = {}) {
  const [state, dispatch, pending] = useActionState<S, FormData>(action as (s: Awaited<S>, f: FormData) => Promise<S>, initial as Awaited<S>);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (opts.resetOnSuccess && state.ok) ref.current?.reset();
  }, [state, opts.resetOnSuccess]);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const fd = new FormData(e.currentTarget, submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement ? submitter : null);
    startTransition(() => dispatch(fd));
  };
  return { state, onSubmit, pending, ref };
}
