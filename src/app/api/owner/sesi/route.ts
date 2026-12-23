import { badan, jawab, ownerDari, SESI_OWNER_JAM } from '@/lib/owner';

export const dynamic = 'force-dynamic';

const SALAH = 'Email atau password salah';

/** Masuk. Akun selain owner dijawab sama dengan password salah, supaya perannya tidak terbaca. */
export async function POST(req: Request): Promise<Response> {
  const { email = '', password = '' } = await badan(req);
  if (!email || !password) return jawab({ error: 'Isi email dan password' }, 400);
  const { ensureDb } = await import('@/lib/db/setup');
  await ensureDb();
  const auth = await import('@/lib/db/auth');
  const user = await auth.userByUsername(email);
  if (!user || user.role !== 'owner') {
    await auth.burnPasswordCheck(password);
    return jawab({ error: SALAH }, 401);
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    const menit = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
    return jawab({ error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${menit} menit.` }, 429);
  }
  if (!(await auth.verifyPassword(password, user.passwordHash))) {
    await auth.recordFailure(user);
    return jawab({ error: SALAH }, 401);
  }
  if (!user.active) return jawab({ error: 'Akun ini dinonaktifkan. Hubungi Superadmin.' }, 403);
  await auth.clearFailures(user.id);
  const { token, expires } = await auth.createSession(user.id, SESI_OWNER_JAM);
  return jawab({ token, sampai: expires.toISOString(), gantiPassword: user.mustChangePassword });
}

export async function GET(req: Request): Promise<Response> {
  const s = await ownerDari(req);
  if (!s) return jawab({ error: 'Sesi berakhir' }, 401);
  return jawab({ nama: s.user.name, email: s.user.username, gantiPassword: s.user.mustChangePassword });
}

export async function DELETE(req: Request): Promise<Response> {
  const s = await ownerDari(req);
  if (s) await (await import('@/lib/db/auth')).deleteSession(s.token);
  return jawab({ ok: true });
}
