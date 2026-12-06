import { ambilFoto, audit, getKaryawan, karyawanByUser } from '@/lib/db/repo';
import { can, currentUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

/**
 * Foto selfie absen. Hanya HR (izin foto.lihat) atau karyawan pemilik foto. Owner, karyawan lain,
 * dan tamu mendapat 404. Setiap akses oleh HR dicatat di log audit.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  if (!/^[0-9a-f]{32}$/.test(id)) return notFound();
  const user = await currentUser();
  if (!user) return notFound();
  const foto = await ambilFoto(id);
  if (!foto) return notFound();

  if (can(user, 'foto.lihat')) {
    const k = await getKaryawan(foto.karyawanId);
    await audit(user.id, 'foto.lihat', `${k?.nik ?? `#${foto.karyawanId}`} ${k?.nama ?? ''}`.trim(), id);
  } else {
    const self = user.role === 'karyawan' ? await karyawanByUser(user.id) : undefined;
    if (!self || self.id !== foto.karyawanId) return notFound();
  }

  return new Response(new Uint8Array(foto.data), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Length': String(foto.data.length),
      'Cache-Control': 'private, no-store',
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
