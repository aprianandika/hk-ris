/**
 * admin = Superadmin: semua hak panel HR + satu-satunya yang menambah/mencabut akun HR.
 * owner = tidak dipakai lagi (2026-12-22): monitoring owner akan jadi aplikasi terpisah; login ditolak.
 */
export const ROLES = ['karyawan', 'hr', 'admin', 'owner'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  karyawan: 'Karyawan',
  hr: 'HR',
  admin: 'Superadmin',
  owner: 'Owner (tidak dipakai)',
};

/** Semua akun login memakai email dengan domain ini (sama seperti akun HK-POS). */
export const LOGIN_DOMAIN = 'hutankertas.id';

/** "Dina" / "dina@hutankertas.id" → "dina@hutankertas.id". Tanpa "@" domain ditambahkan otomatis. */
export function emailLogin(raw: string): string {
  const s = raw.trim().toLowerCase();
  return s === '' || s.includes('@') ? s : `${s}@${LOGIN_DOMAIN}`;
}

export function emailLoginProblem(email: string): string | undefined {
  const [nama = '', domain, ...sisa] = email.split('@');
  return /^[a-z0-9._-]{2,40}$/.test(nama) && domain === LOGIN_DOMAIN && sisa.length === 0
    ? undefined
    : `Email login harus nama@${LOGIN_DOMAIN} (nama 2–40 karakter: huruf, angka, titik, minus)`;
}

export const BRAND = {
  product: 'HK-RIS',
  company: 'Hutan Kertas',
  tagline: 'Absensi & data karyawan Hutan Kertas',
  /** Kontak penanggung jawab data pribadi, tampil di pemberitahuan privasi (diatur di Pengaturan). */
} as const;

/** Versi teks persetujuan; naikkan bila isi pemberitahuan privasi berubah → karyawan setuju ulang. */
export const CONSENT_VERSION = 1;
