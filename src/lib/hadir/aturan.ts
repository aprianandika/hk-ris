// Aturan absensi HK-RIS: geofence, shift efektif, dan status masuk/pulang. Murni, tanpa I/O.

import { distanceM, type GeoPointE6 } from './geo';
import { addDays, hhmmToMinutes, weekday, wibToUtc } from './waktu';

// ── Lokasi ──────────────────────────────────────────────────────────────────────────────────

export interface Lokasi extends GeoPointE6 {
  nama: string;
  radiusM: number;
  /** Akurasi GPS terburuk yang masih diterima (meter). */
  akurasiMaksM: number;
}

/** Pin Google Maps Hutan Kertas (J8PJ+JJ, Kutamekar, Ciampel, Karawang). */
export const LOKASI_DEFAULT: Lokasi = {
  nama: 'Hutan Kertas',
  latE6: -6_363_388,
  lngE6: 107_331_612,
  radiusM: 250,
  akurasiMaksM: 100,
};

export const RADIUS_MIN_M = 50;
export const RADIUS_MAX_M = 1000;

export type CekLokasi =
  | { ok: true; jarakM: number }
  | { ok: false; alasan: 'akurasi'; jarakM: number; akurasiM: number }
  | { ok: false; alasan: 'luar'; jarakM: number };

/**
 * Akurasi diperiksa lebih dulu: posisi yang melenceng ratusan meter tidak bisa dipercaya,
 * baik untuk menerima maupun menolak. Batas radius termasuk (jarak = radius → diterima).
 */
export function cekLokasi(lokasi: Lokasi, posisi: GeoPointE6, akurasiM: number): CekLokasi {
  const jarakM = distanceM(lokasi, posisi);
  if (!Number.isFinite(akurasiM) || akurasiM > lokasi.akurasiMaksM) return { ok: false, alasan: 'akurasi', jarakM, akurasiM: Math.round(akurasiM) };
  if (jarakM > lokasi.radiusM) return { ok: false, alasan: 'luar', jarakM };
  return { ok: true, jarakM };
}

export const toE6 = (deg: number): number => Math.round(deg * 1e6);

// ── Shift ───────────────────────────────────────────────────────────────────────────────────

export interface Shift {
  id: number;
  nama: string;
  /** "HH:MM" WIB */
  mulai: string;
  selesai: string;
  toleransiMenit: number;
  aktif: boolean;
}

export interface JadwalKaryawan {
  id: number;
  /** Shift harian bawaan; null = belum diatur (semua hari libur sampai diatur HR). */
  shiftBawaanId: number | null;
  /** Hari libur mingguan 0–6 (Minggu–Sabtu); null = tidak ada. Bawaan HK: Selasa (2). */
  hariLibur: number | null;
}

/** Pengecualian per tanggal dari HR: shiftId null = libur pada tanggal itu. */
export type Pengecualian = ReadonlyMap<string, number | null>;

/** Shift yang berlaku untuk karyawan pada tanggal tertentu; null = libur. */
export function shiftEfektif(k: JadwalKaryawan, tanggal: string, pengecualian: Pengecualian | undefined, shifts: ReadonlyMap<number, Shift>): Shift | null {
  if (pengecualian?.has(tanggal)) {
    const id = pengecualian.get(tanggal) ?? null;
    return id === null ? null : (shifts.get(id) ?? null);
  }
  if (k.hariLibur !== null && weekday(tanggal) === k.hariLibur) return null;
  if (k.shiftBawaanId === null) return null;
  const s = shifts.get(k.shiftBawaanId);
  return s && s.aktif ? s : null;
}

export interface JamShift {
  mulai: string;
  selesai: string;
  toleransiMenit: number;
}

export function mulaiShift(tanggal: string, s: JamShift): Date {
  return wibToUtc(tanggal, s.mulai);
}

/** Akhir shift; shift yang melewati tengah malam berakhir di tanggal berikutnya. */
export function selesaiShift(tanggal: string, s: JamShift): Date {
  const lewat = hhmmToMinutes(s.selesai) <= hhmmToMinutes(s.mulai);
  return wibToUtc(lewat ? addDays(tanggal, 1) : tanggal, s.selesai);
}

/** Absen masuk dibuka 2 jam sebelum shift dan ditutup saat shift berakhir. */
export const BUKA_SEBELUM_MENIT = 120;

export type JendelaMasuk = { ok: true } | { ok: false; alasan: 'belum'; bukaPukul: Date } | { ok: false; alasan: 'lewat' };

export function jendelaMasuk(tanggal: string, s: JamShift, saat: Date): JendelaMasuk {
  const buka = new Date(mulaiShift(tanggal, s).getTime() - BUKA_SEBELUM_MENIT * 60_000);
  if (saat < buka) return { ok: false, alasan: 'belum', bukaPukul: buka };
  if (saat >= selesaiShift(tanggal, s)) return { ok: false, alasan: 'lewat' };
  return { ok: true };
}

export type StatusMasuk = 'tepat' | 'telat' | 'libur';
export type StatusPulang = 'tepat' | 'cepat' | 'libur';

/** Telat = lewat dari toleransi; menit telat dihitung dari jam mulai shift. */
export function statusMasuk(tanggal: string, s: JamShift | null, masuk: Date): { status: StatusMasuk; telatMenit: number } {
  if (!s) return { status: 'libur', telatMenit: 0 };
  const telat = Math.floor((masuk.getTime() - mulaiShift(tanggal, s).getTime()) / 60_000);
  return telat > s.toleransiMenit ? { status: 'telat', telatMenit: telat } : { status: 'tepat', telatMenit: 0 };
}

export function statusPulang(tanggal: string, s: JamShift | null, pulang: Date): { status: StatusPulang; cepatMenit: number } {
  if (!s) return { status: 'libur', cepatMenit: 0 };
  const cepat = Math.ceil((selesaiShift(tanggal, s).getTime() - pulang.getTime()) / 60_000);
  return cepat > 0 ? { status: 'cepat', cepatMenit: cepat } : { status: 'tepat', cepatMenit: 0 };
}
