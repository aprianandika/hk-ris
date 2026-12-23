'use server';

// Foto profil karyawan: opsional, dipasang dan dihapus oleh pemiliknya sendiri. Terpisah dari
// selfie absen, jadi tidak ikut terhapus oleh masa simpan selfie.

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { actor, fail, isState, type FormState } from '@/lib/forms';
import type { User } from '@/lib/db/auth';
import { CONSENT_VERSION } from '@/lib/types';

const MIN = 1_000;
const MAKS = 400_000;

async function pemilik(user: User) {
  const repo = await import('@/lib/db/repo');
  const emp = await repo.karyawanByUser(user.id);
  if (!emp || !emp.aktif) return undefined;
  return (await repo.sudahSetuju(user.id, CONSENT_VERSION)) ? { repo, emp } : undefined;
}

export async function simpanFotoProfil(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await actor('absen');
  if (isState(user)) return user;
  const p = await pemilik(user);
  if (!p) return fail('Akun ini belum bisa memasang foto profil. Hubungi HR.');
  const f = form.get('foto');
  if (!(f instanceof File) || f.size === 0) return fail('Pilih foto dulu');
  if (f.size < MIN || f.size > MAKS) return fail('Ukuran foto tidak wajar. Coba foto lain.');
  const buf = Buffer.from(await f.arrayBuffer());
  if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) return fail('Format foto harus JPEG');
  await p.repo.simpanFotoProfil(p.emp.id, buf);
  revalidatePath('/', 'layout');
  redirect('/saya');
}

export async function hapusFotoProfil(): Promise<FormState> {
  const user = await actor('absen');
  if (isState(user)) return user;
  const p = await pemilik(user);
  if (!p) return fail('Akun ini tidak punya foto profil');
  await p.repo.hapusFotoProfil(p.emp.id);
  revalidatePath('/', 'layout');
  redirect('/saya');
}
