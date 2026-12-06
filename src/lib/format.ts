import type { StatusHarian } from '@/lib/hadir/rekap';
import { wibTime } from '@/lib/hadir/waktu';

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'neutral' | 'accent';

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
