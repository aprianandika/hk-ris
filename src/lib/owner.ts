// Pintu baca-saja untuk aplikasi owner (owner.hutankertas.id). Akunnya disimpan di sini (role owner),
// tetapi tidak bisa membuka halaman HK-RIS mana pun. Foto, koordinat, NIK, dan nomor HP tidak ikut dikirim.

import type { User } from '@/lib/db/auth';

/** Owner membuka aplikasinya dari HP sendiri; sesinya dibuat lebih panjang dari sesi panel HR. */
export const SESI_OWNER_JAM = 30 * 24;

export function jawab(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function tokenDari(req: Request): string | undefined {
  return /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.get('authorization') ?? '')?.[1];
}

/** Owner pemilik token; peran lain ditolak walau tokennya sah. */
export async function ownerDari(req: Request): Promise<{ user: User; token: string } | undefined> {
  const token = tokenDari(req);
  if (!token) return undefined;
  const { ensureDb } = await import('./db/setup');
  await ensureDb();
  const { userForSession } = await import('./db/auth');
  const user = await userForSession(token);
  return user?.role === 'owner' ? { user, token } : undefined;
}

export async function badan(req: Request): Promise<Record<string, string>> {
  const b: unknown = await req.json().catch(() => null);
  if (!b || typeof b !== 'object') return {};
  return Object.fromEntries(Object.entries(b).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].length <= 200));
}
