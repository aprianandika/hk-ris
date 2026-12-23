import { badan, jawab, ownerDari } from '@/lib/owner';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const s = await ownerDari(req);
  if (!s) return jawab({ error: 'Sesi berakhir' }, 401);
  const auth = await import('@/lib/db/auth');
  const { lama = '', baru = '' } = await badan(req);
  // Tebakan password lama dihitung seperti gagal login, supaya tidak bisa dicoba tanpa batas.
  if (s.user.lockedUntil && s.user.lockedUntil.getTime() > Date.now()) return jawab({ error: 'Terlalu banyak percobaan gagal. Coba lagi nanti.' }, 429);
  if (!(await auth.verifyPassword(lama, s.user.passwordHash))) {
    await auth.recordFailure(s.user);
    return jawab({ error: 'Password saat ini salah' }, 400);
  }
  const masalah = auth.secretProblem('owner', baru);
  if (masalah) return jawab({ error: masalah }, 400);
  if (baru === lama) return jawab({ error: 'Password baru harus berbeda dari yang lama' }, 400);
  await auth.setPassword(s.user.id, baru, false, s.token);
  return jawab({ ok: true });
}
