import type { StatusHarian } from '@/lib/hadir/rekap';
import { wibTime } from '@/lib/hadir/waktu';

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'neutral' | 'accent';

/** Aksi di log audit dalam kalimat biasa; kode aslinya tetap tersimpan di database. */
export const AKSI_LABEL: Record<string, string> = {
  'absen.koreksi': 'Mengoreksi absensi',
  'foto.bersihkan_manual': 'Membersihkan foto lama',
  'foto.hapus_otomatis': 'Foto lama terhapus otomatis',
  'foto.lihat': 'Membuka foto selfie',
  'impor.data': 'Mengimpor data',
  'izin.hapus': 'Menghapus izin',
  'izin.simpan': 'Mencatat izin',
  'jadwal.ubah': 'Mengubah jadwal',
  'karyawan.aktifkan': 'Mengaktifkan karyawan',
  'karyawan.nonaktifkan': 'Menonaktifkan karyawan',
  'karyawan.reset_pin': 'Mereset PIN',
  'karyawan.tambah': 'Menambah karyawan',
  'karyawan.ubah': 'Mengubah data karyawan',
  'laporan.unduh': 'Mengunduh laporan',
  'pengaturan.ubah': 'Mengubah pengaturan',
  'pengguna.aktifkan': 'Mengaktifkan akun HR',
  'pengguna.cabut_hr': 'Mencabut akses HR',
  'pengguna.jadikan_hr': 'Memberi akses HR',
  'pengguna.tambah_owner': 'Membuat akun owner',
  'pengguna.nonaktifkan': 'Menonaktifkan akun HR',
  'pengguna.reset_password': 'Mereset password HR',
  'privasi.setuju': 'Menyetujui pemberitahuan privasi',
  'shift.tambah': 'Menambah shift',
  'shift.ubah': 'Mengubah shift',
  'uji_lokasi.mati': 'Mematikan mode uji lokasi',
  'uji_lokasi.nyala': 'Menyalakan mode uji lokasi',
};

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();
}

export function jam(d: Date | null | undefined): string {
  return d ? wibTime(d) : '–';
}

export function persen(v: number | null): string {
  return v === null ? '–' : `${v.toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;
}

export function meter(m: number | null | undefined): string {
  return m === null || m === undefined ? '–' : m >= 1000 ? `${(m / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} km` : `${m} m`;
}

export const STATUS_TONE: Record<StatusHarian, Tone> = {
  hadir: 'good',
  telat: 'warn',
  masuk_libur: 'info',
  izin: 'info',
  sakit: 'info',
  cuti: 'info',
  libur: 'neutral',
  belum_mulai: 'neutral',
  belum_absen: 'bad',
};

export const HARI_LIBUR_LABEL = (d: number | null): string => (d === null ? 'Tanpa libur tetap' : ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][d]!);
