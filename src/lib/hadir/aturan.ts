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
  /** Rencana shift (opsional, hanya untuk papan HR); null = bebas, shift dibaca dari jam absen. */
  shiftBawaanId: number | null;
  /** Hari libur mingguan 0–6 (Minggu–Sabtu); null = tidak ada. Bawaan HK: Selasa (2). */
  hariLibur: number | null;
}

/** Pengecualian per tanggal dari HR: shiftId null = libur pada tanggal itu. */
export type Pengecualian = ReadonlyMap<string, number | null>;

/** Rencana satu hari: shift tertentu, 'bebas' (hari kerja, shift ikut jam absen), atau null = libur. */
export type JadwalHari = Shift | 'bebas' | null;

export const rencanaShift = (j: JadwalHari): Shift | null => (j === 'bebas' ? null : j);

export function shiftEfektif(k: JadwalKaryawan, tanggal: string, pengecualian: Pengecualian | undefined, shifts: ReadonlyMap<number, Shift>): JadwalHari {
  if (pengecualian?.has(tanggal)) {
    const id = pengecualian.get(tanggal) ?? null;
    return id === null ? null : (shifts.get(id) ?? 'bebas');
  }
  if (k.hariLibur !== null && weekday(tanggal) === k.hariLibur) return null;
  if (k.shiftBawaanId === null) return 'bebas';
  const s = shifts.get(k.shiftBawaanId);
  return s && s.aktif ? s : 'bebas';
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

/** Absen dalam ±60 menit dari jam mulai = masuk shift itu. */
export const JENDELA_SHIFT_MENIT = 60;
const JENDELA_MS = JENDELA_SHIFT_MENIT * 60_000;

export type DeteksiShift = { ok: true; shift: Shift } | { ok: false; alasan: 'belum'; bukaPukul: Date; shift: Shift } | { ok: false; alasan: 'lewat' };

/**
 * Shift dibaca dari jam absen: yang jam mulainya terdekat dalam ±60 menit (bila lebih dari satu
 * cocok, rencana HR didahulukan). Di luar itu, shift terakhir yang sedang berjalan (jadi telat).
 */
export function deteksiShift(tanggal: string, shifts: Iterable<Shift>, saat: Date, rencana: Shift | null = null): DeteksiShift {
  const semua = [...shifts]
    .filter((s) => s.aktif)
    .map((s) => ({ s, mulai: mulaiShift(tanggal, s).getTime() }))
    .sort((a, b) => a.mulai - b.mulai);
  const t = saat.getTime();
  const cocok = semua.filter((x) => Math.abs(t - x.mulai) <= JENDELA_MS).sort((a, b) => Math.abs(t - a.mulai) - Math.abs(t - b.mulai));
  const pilih = cocok.find((x) => x.s.id === rencana?.id) ?? cocok[0] ?? semua.filter((x) => x.mulai <= t && t < selesaiShift(tanggal, x.s).getTime()).pop();
  if (pilih) return { ok: true, shift: pilih.s };
  const nanti = semua.find((x) => x.mulai > t);
  return nanti ? { ok: false, alasan: 'belum', bukaPukul: new Date(nanti.mulai - JENDELA_MS), shift: nanti.s } : { ok: false, alasan: 'lewat' };
}

/** Shift yang bisa diteruskan dari s: mulai sebelum/saat s berakhir dan selesai lebih malam. */
export function shiftLanjutan(tanggal: string, s: JamShift, shifts: Iterable<Shift>): Shift | null {
  const mulai = mulaiShift(tanggal, s);
  const selesai = selesaiShift(tanggal, s);
  return [...shifts].find((x) => x.aktif && mulaiShift(tanggal, x) > mulai && mulaiShift(tanggal, x) <= selesai && selesaiShift(tanggal, x) > selesai) ?? null;
}

/**
 * Batas absen pulang: saat absen masuk shift pertama hari berikutnya dibuka. Lewat dari itu,
 * catatan kemarin dianggap lupa pulang dan karyawan langsung bisa absen masuk lagi.
 */
export function batasPulang(tanggal: string, s: JamShift | null, shifts: Iterable<Shift>): Date {
  const besok = addDays(tanggal, 1);
  const buka = [...shifts].filter((x) => x.aktif).map((x) => mulaiShift(besok, x).getTime() - JENDELA_MS);
  const pertama = buka.length ? Math.min(...buka) : wibToUtc(besok, '07:00').getTime();
  return new Date(Math.max(pertama, s ? selesaiShift(tanggal, s).getTime() + JENDELA_MS : 0));
}

export type StatusMasuk = 'tepat' | 'telat' | 'libur';
/** long = shift pertama yang diteruskan ke shift berikutnya. */
export type StatusPulang = 'tepat' | 'cepat' | 'libur' | 'long';

/** Telat = lewat dari toleransi; menit telat dihitung dari jam mulai shift. */
export function statusMasuk(tanggal: string, s: JamShift | null, masuk: Date): { status: StatusMasuk; telatMenit: number } {
  if (!s) return { status: 'libur', telatMenit: 0 };
  const telat = Math.floor((masuk.getTime() - mulaiShift(tanggal, s).getTime()) / 60_000);
  return telat > s.toleransiMenit ? { status: 'telat', telatMenit: telat } : { status: 'tepat', telatMenit: 0 };
}

/** Long shift = ada shift lanjutan dan pulang paling cepat 60 menit sebelum shift lanjutan itu selesai (HK: mulai 00:00). */
export function statusPulang(tanggal: string, s: JamShift | null, pulang: Date, lanjutan: Shift | null = null): { status: StatusPulang; cepatMenit: number } {
  if (!s) return { status: 'libur', cepatMenit: 0 };
  if (lanjutan && pulang.getTime() >= selesaiShift(tanggal, lanjutan).getTime() - JENDELA_MS) return { status: 'long', cepatMenit: 0 };
  const cepat = Math.ceil((selesaiShift(tanggal, s).getTime() - pulang.getTime()) / 60_000);
  return cepat > 0 ? { status: 'cepat', cepatMenit: cepat } : { status: 'tepat', cepatMenit: 0 };
}
