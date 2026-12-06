/** admin = Admin HR (superadmin): semua hak HR + kelola akun HR & Owner. */
export const ROLES = ['karyawan', 'hr', 'admin', 'owner'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  karyawan: 'Karyawan',
  hr: 'HR',
  admin: 'Admin HR',
  owner: 'Owner',
};

export const BRAND = {
  product: 'HK-RIS',
  company: 'Hutan Kertas',
  tagline: 'Absensi & data karyawan Hutan Kertas',
  /** Kontak penanggung jawab data pribadi, tampil di pemberitahuan privasi (diatur di Pengaturan). */
} as const;

/** Versi teks persetujuan; naikkan bila isi pemberitahuan privasi berubah → karyawan setuju ulang. */
export const CONSENT_VERSION = 1;
