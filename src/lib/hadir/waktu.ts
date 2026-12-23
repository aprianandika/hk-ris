// Waktu kerja selalu di zona WIB (UTC+7, tanpa DST). Database menyimpan DATETIME dalam UTC;
// fungsi di sini mengubah instan (Date) ke tanggal/jam WIB dan sebaliknya. Murni, tanpa I/O.

const WIB_MS = 7 * 3_600_000;

/** Instan sekarang; APP_NOW (ISO) membekukan jam untuk uji/demo. */
export function now(): Date {
  const fixed = process.env.APP_NOW;
  if (fixed) {
    const d = new Date(fixed);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

/** Tanggal WIB (YYYY-MM-DD) dari sebuah instan. */
export function wibDate(d: Date): string {
  return new Date(d.getTime() + WIB_MS).toISOString().slice(0, 10);
}

/** Jam WIB "HH:MM" dari sebuah instan. */
export function wibTime(d: Date): string {
  return new Date(d.getTime() + WIB_MS).toISOString().slice(11, 16);
}

/** Instan untuk tanggal + jam WIB. */
export function wibToUtc(date: string, hhmm: string): Date {
  return new Date(`${date}T${hhmm}:00+07:00`);
}

export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function isHHMM(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export function hhmmToMinutes(s: string): number {
  return Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = Minggu … 6 = Sabtu. */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;
export const HARI_PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;
export const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'] as const;

/** "2026-12" valid? */
export function isMonth(s: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

/** Semua tanggal dalam bulan "YYYY-MM". */
export function monthDates(month: string): string[] {
  const out: string[] = [];
  let d = `${month}-01`;
  while (d.startsWith(month)) {
    out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return `${BULAN[m - 1]} ${y}`;
}

/** Senin dari minggu yang memuat tanggal ini. */
export function mondayOf(date: string): string {
  const wd = weekday(date);
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

/** "Senin, 7 Desember 2026" */
export function longDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${HARI[weekday(date)]}, ${d} ${BULAN[m - 1]} ${y}`;
}

/** "7 Des" */
export function shortDate(date: string): string {
  const [, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${d} ${BULAN[m - 1]!.slice(0, 3)}`;
}

/** 135 → "2 j 15 m" */
export function durasi(menit: number): string {
  if (menit <= 0) return '0 mnt';
  const j = Math.floor(menit / 60);
  const m = menit % 60;
  return j > 0 ? `${j} j${m ? ` ${m} mnt` : ''}` : `${m} mnt`;
}
