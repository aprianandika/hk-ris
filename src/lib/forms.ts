// Bantuan kecil untuk server action: pembacaan FormData dan pemeriksaan izin. Hanya untuk server.

import { isIsoDate } from '@/lib/hadir/waktu';
import { can, currentUser, type Permission } from '@/lib/session';
import type { User } from '@/lib/db/auth';
import { fail, type FormState } from './form-state';

export { done, fail, type FormState } from './form-state';

export function str(form: FormData, key: string): string {
  return String(form.get(key) ?? '').trim();
}

export function int(form: FormData, key: string): number {
  const raw = str(form, key);
  return raw === '' || !/^-?\d+$/.test(raw) ? Number.NaN : Number(raw);
}

/** Tanggal ISO atau null bila kosong; undefined bila diisi tapi tidak valid. */
export function optDate(form: FormData, key: string): string | null | undefined {
  const raw = str(form, key);
  if (raw === '') return null;
  return isIsoDate(raw) ? raw : undefined;
}

/** Pengguna login yang punya izin; selain itu hasil form berisi pesan error. */
export async function actor(permission: Permission): Promise<User | FormState> {
  const user = await currentUser();
  if (!user) return fail('Sesi berakhir, silakan masuk lagi');
  if (!can(user, permission)) return fail('Anda tidak berwenang melakukan ini');
  return user;
}

export function isState(x: User | FormState): x is FormState {
  return 'errors' in x;
}
