import { cache } from 'react';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import type { User } from '@/lib/db/auth';
import { CONSENT_VERSION, type Role } from '@/lib/types';

/** Cookie berisi token sesi acak; database menyimpan hash-nya saja. */
export const AUTH_COOKIE = 'hk_ris_session';

/**
 * Empat peran:
 * - karyawan: absen dan melihat riwayatnya sendiri;
 * - hr: mengelola karyawan, jadwal, absensi (termasuk foto & koordinat), laporan, pengaturan;
 * - admin (Admin HR, superadmin): semua hak HR + satu-satunya yang bisa membuat/mengelola akun HR & Owner;
 * - owner: dashboard baca-saja tanpa foto dan koordinat.
 */
export type Permission = 'absen' | 'hr.lihat' | 'hr.ubah' | 'foto.lihat' | 'pengguna.kelola' | 'owner.lihat';

const PERMISSIONS: Record<Role, readonly Permission[]> = {
  karyawan: ['absen'],
  hr: ['hr.lihat', 'hr.ubah', 'foto.lihat'],
  admin: ['hr.lihat', 'hr.ubah', 'foto.lihat', 'pengguna.kelola'],
  owner: ['owner.lihat'],
};

export function can(user: Pick<User, 'role'>, permission: Permission): boolean {
  return PERMISSIONS[user.role].includes(permission);
}

export const HOME: Record<Role, string> = { karyawan: '/absen', hr: '/hr', admin: '/hr', owner: '/owner' };

/** Pengguna yang sedang login, dihitung sekali per request. */
export const currentSession = cache(async (): Promise<User | undefined> => {
  const token = (await cookies()).get(AUTH_COOKIE)?.value;
  if (!token) return undefined;
  const { ensureDb } = await import('./db/setup');
  await ensureDb();
  const { userForSession } = await import('./db/auth');
  return userForSession(token);
});

/** Pengguna yang boleh memakai aplikasi (sudah mengganti password/PIN sementara). */
export async function currentUser(): Promise<User | undefined> {
  const u = await currentSession();
  return u && !u.mustChangePassword ? u : undefined;
}

export async function requireUser(): Promise<User> {
  const u = await currentSession();
  if (!u) redirect('/login');
  if (u.mustChangePassword) redirect('/akun/password');
  return u;
}

/** Halaman tanpa izin dijawab 404, supaya keberadaannya tidak terbaca. */
export async function requirePermission(permission: Permission): Promise<User> {
  const u = await requireUser();
  if (!can(u, permission)) notFound();
  return u;
}

/** Karyawan wajib menyetujui pemberitahuan privasi versi terbaru sebelum absen. */
export async function requireKaryawan(): Promise<User> {
  const u = await requirePermission('absen');
  const { sudahSetuju } = await import('./db/repo');
  if (!(await sudahSetuju(u.id, CONSENT_VERSION))) redirect('/persetujuan');
  return u;
}
