'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUTH_COOKIE, currentSession, HOME } from '@/lib/session';
import { CONSENT_VERSION } from '@/lib/types';

export interface AuthState {
  ok: boolean;
  errors: string[];
  message?: string;
}

const WRONG = 'Email atau PIN/password salah';

export async function passwordLogin(_prev: AuthState, form: FormData): Promise<AuthState> {
  const { ensureDb } = await import('@/lib/db/setup');
  try {
    await ensureDb();
  } catch (err) {
    return { ok: false, errors: [`Database belum siap: ${err instanceof Error ? err.message : String(err)}`] };
  }
  const auth = await import('@/lib/db/auth');
  const username = auth.normalizeUsername(String(form.get('username') ?? ''));
  const password = String(form.get('password') ?? '');
  if (!username || !password) return { ok: false, errors: ['Isi email dan PIN/password'] };

  const user = await auth.userByUsername(username);
  if (!user) {
    await auth.burnPasswordCheck(password);
    return { ok: false, errors: [WRONG] };
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
    return { ok: false, errors: [`Terlalu banyak percobaan gagal. Coba lagi dalam ${minutes} menit.`] };
  }
  if (!(await auth.verifyPassword(password, user.passwordHash))) {
    await auth.recordFailure(user);
    return { ok: false, errors: [WRONG] };
  }
  if (!user.active) return { ok: false, errors: ['Akun ini dinonaktifkan. Hubungi HR.'] };
  if (user.role === 'owner') return { ok: false, errors: ['Akun owner dipakai di aplikasi owner, bukan di aplikasi absensi ini.'] };

  await auth.clearFailures(user.id);
  const { token, expires } = await auth.createSession(user.id);
  (await cookies()).set(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires,
  });
  if (user.mustChangePassword) redirect('/akun/password');
  if (user.role === 'karyawan') {
    const { sudahSetuju } = await import('@/lib/db/repo');
    if (!(await sudahSetuju(user.id, CONSENT_VERSION))) redirect('/persetujuan');
  }
  redirect(HOME[user.role]);
}

export async function changePassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const user = await currentSession();
  if (!user) redirect('/login');
  const auth = await import('@/lib/db/auth');
  const isPin = user.role === 'karyawan';
  const label = isPin ? 'PIN' : 'Password';
  const current = String(form.get('current') ?? '');
  const next = String(form.get('next') ?? '');
  const confirm = String(form.get('confirm') ?? '');
  if (!(await auth.verifyPassword(current, user.passwordHash))) return { ok: false, errors: [`${label} saat ini salah`] };
  const problem = auth.secretProblem(user.role, next);
  if (problem) return { ok: false, errors: [problem] };
  if (next !== confirm) return { ok: false, errors: [`Konfirmasi ${label} tidak sama`] };
  if (next === current) return { ok: false, errors: [`${label} baru harus berbeda dari yang lama`] };
  const token = (await cookies()).get(AUTH_COOKIE)?.value;
  await auth.setPassword(user.id, next, false, token);
  if (user.mustChangePassword) redirect(user.role === 'karyawan' ? '/persetujuan' : HOME[user.role]);
  return { ok: true, errors: [], message: `${label} diganti. Sesi di perangkat lain sudah diakhiri.` };
}

export async function logout(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(AUTH_COOKIE)?.value;
  if (token) {
    const { deleteSession } = await import('@/lib/db/auth');
    await deleteSession(token).catch(() => undefined);
  }
  jar.delete(AUTH_COOKIE);
  redirect('/login');
}

/** Karyawan menyetujui pemberitahuan privasi versi terbaru. */
export async function setujuiPrivasi(_prev: AuthState, form: FormData): Promise<AuthState> {
  const user = await currentSession();
  if (!user || user.mustChangePassword) redirect('/login');
  if (form.get('setuju') !== 'ya') return { ok: false, errors: ['Centang persetujuan untuk melanjutkan. Bila tidak setuju, hubungi HR untuk cara absen lain.'] };
  const { catatSetuju, audit } = await import('@/lib/db/repo');
  await catatSetuju(user.id, CONSENT_VERSION);
  await audit(user.id, 'privasi.setuju', `versi ${CONSENT_VERSION}`);
  redirect('/absen');
}
