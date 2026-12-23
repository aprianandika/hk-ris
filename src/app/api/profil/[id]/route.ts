import { ambilFotoProfil, karyawanByUser } from '@/lib/db/repo';
import { can, currentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

/** Foto profil: hanya pemiliknya dan panel HR. Id berganti setiap foto diganti, jadi aman di-cache sebentar. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!/^[0-9a-f]{32}$/.test(id)) return notFound();
  const user = await currentUser();
  if (!user) return notFound();
  const foto = await ambilFotoProfil(id);
  if (!foto) return notFound();
  if (!can(user, 'hr.lihat') && (await karyawanByUser(user.id))?.id !== foto.karyawanId) return notFound();
  return new Response(new Uint8Array(foto.data), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Length': String(foto.data.length),
      'Cache-Control': 'private, max-age=3600',
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
