import { timingSafeEqual } from 'node:crypto';
import { bersihkanFoto } from '@/lib/hadir/data';
import { ensureDb } from '@/lib/db/setup';

export const dynamic = 'force-dynamic';

/**
 * Pembersihan foto terjadwal (opsional; aplikasi juga membersihkan sendiri saat dipakai).
 *   curl -X POST -H "Authorization: Bearer $CRON_TOKEN" https://<domain>/api/cron/purge
 * Tanpa CRON_TOKEN di env, route ini tidak aktif (404).
 */
async function handle(req: Request): Promise<Response> {
  const token = process.env.CRON_TOKEN ?? '';
  if (token.length < 16) return new Response('Not found', { status: 404 });
  const given = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return new Response('Not found', { status: 404 });
  await ensureDb();
  const n = (await bersihkanFoto(true)) ?? 0;
  return Response.json({ ok: true, dihapus: n });
}

export const POST = handle;
export const GET = handle;
