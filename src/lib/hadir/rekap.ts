// Rekap kehadiran: status harian (dashboard HR/Owner) dan rekap bulanan per karyawan. Murni.

import { mulaiShift, type JadwalHari, type Shift } from './aturan';

export type JenisIzin = 'izin' | 'sakit' | 'cuti';
export const JENIS_IZIN: readonly JenisIzin[] = ['izin', 'sakit', 'cuti'];

export interface BarisAbsen {
  karyawanId: number;
  tanggal: string;
  masuk: Date | null;
  pulang: Date | null;
  statusMasuk: 'tepat' | 'telat' | 'libur' | null;
  statusPulang: 'tepat' | 'cepat' | 'libur' | 'long' | null;
  telatMenit: number;
  cepatMenit: number;
}

export interface BarisIzin {
  karyawanId: number;
  tanggal: string;
  jenis: JenisIzin;
}

export interface KaryawanRekap {
  id: number;
  tglMasuk: string;
}

// ── Status hari ini ─────────────────────────────────────────────────────────────────────────

export type StatusHarian =
  | 'hadir' // sudah masuk, tepat waktu
  | 'telat' // sudah masuk, telat
  | 'masuk_libur' // masuk pada hari libur = lembur
  | 'izin'
  | 'sakit'
  | 'cuti'
  | 'libur'
  | 'belum_mulai' // shift belum mulai (+ toleransi)
  | 'belum_absen'; // shift sudah mulai, belum ada absen masuk

export const STATUS_HARIAN_LABEL: Record<StatusHarian, string> = {
  hadir: 'Hadir',
  telat: 'Telat',
  masuk_libur: 'Lembur',
  izin: 'Izin',
  sakit: 'Sakit',
  cuti: 'Cuti',
  libur: 'Libur',
  belum_mulai: 'Belum mulai',
  belum_absen: 'Belum absen',
};

/** Jadwal 'bebas' baru dianggap belum absen setelah shift terakhir hari itu mulai (+ toleransi). */
export function statusHarian(tanggal: string, jadwal: JadwalHari, absen: BarisAbsen | undefined, izin: BarisIzin | undefined, saat: Date, shifts: readonly Shift[] = []): StatusHarian {
  if (absen?.masuk) {
    if (absen.statusMasuk === 'libur') return 'masuk_libur';
    return absen.statusMasuk === 'telat' ? 'telat' : 'hadir';
  }
  if (izin) return izin.jenis;
  if (!jadwal) return 'libur';
  const acuan = jadwal === 'bebas' ? shifts.filter((s) => s.aktif) : [jadwal];
  const batas = Math.max(...acuan.map((s) => mulaiShift(tanggal, s).getTime() + s.toleransiMenit * 60_000));
  return acuan.length && saat.getTime() > batas ? 'belum_absen' : 'belum_mulai';
}

// ── Rekap bulanan ───────────────────────────────────────────────────────────────────────────

export interface Rekap {
  /** Hari dengan shift yang sudah dievaluasi (hari lalu, atau hari ini bila sudah ada absen/izin). */
  terjadwal: number;
  hadir: number;
  tepat: number;
  telat: number;
  telatMenit: number;
  pulangCepat: number;
  pulangCepatMenit: number;
  /** Masuk tapi tidak absen pulang (hanya hari yang sudah lewat). */
  tanpaPulang: number;
  /** Lembur: hari libur tetap masuk. */
  masukLibur: number;
  lemburMenit: number;
  /** Shift pertama yang diteruskan ke shift berikutnya. */
  longShift: number;
  izin: number;
  sakit: number;
  cuti: number;
  /** Hari terjadwal tanpa absen masuk dan tanpa izin/sakit/cuti. */
  alpa: number;
  menitKerja: number;
  /** hadir ÷ (terjadwal − izin/sakit/cuti di hari terjadwal), 0–100; null bila pembaginya 0. */
  persenHadir: number | null;
}

export interface HariRekap {
  tanggal: string;
  terjadwal: number;
  hadir: number;
  telat: number;
  alpa: number;
  izin: number;
}

export interface InputRekap {
  tanggal: readonly string[];
  hariIni: string;
  karyawan: readonly KaryawanRekap[];
  shiftUntuk: (karyawanId: number, tanggal: string) => JadwalHari;
  absen: readonly BarisAbsen[];
  izin: readonly BarisIzin[];
}

export function rekapKosong(): Rekap {
  return {
    terjadwal: 0,
    hadir: 0,
    tepat: 0,
    telat: 0,
    telatMenit: 0,
    pulangCepat: 0,
    pulangCepatMenit: 0,
    tanpaPulang: 0,
    masukLibur: 0,
    lemburMenit: 0,
    longShift: 0,
    izin: 0,
    sakit: 0,
    cuti: 0,
    alpa: 0,
    menitKerja: 0,
    persenHadir: null,
  };
}

const kunci = (id: number, tanggal: string) => `${id}|${tanggal}`;

export function rekapBulanan(input: InputRekap): { perKaryawan: Map<number, Rekap>; perHari: HariRekap[]; total: Rekap } {
  const absen = new Map(input.absen.map((a) => [kunci(a.karyawanId, a.tanggal), a]));
  const izin = new Map(input.izin.map((i) => [kunci(i.karyawanId, i.tanggal), i]));
  const perKaryawan = new Map<number, Rekap>();
  const perHari = new Map<string, HariRekap>(input.tanggal.map((t) => [t, { tanggal: t, terjadwal: 0, hadir: 0, telat: 0, alpa: 0, izin: 0 }]));
  const izinTerjadwal = new Map<number, number>();

  for (const k of input.karyawan) {
    const r = rekapKosong();
    let izinDiJadwal = 0;
    for (const t of input.tanggal) {
      if (t < k.tglMasuk || t > input.hariIni) continue;
      const a = absen.get(kunci(k.id, t));
      const i = izin.get(kunci(k.id, t));
      const lewat = t < input.hariIni;
      if (!lewat && !a?.masuk && !i) continue; // hari ini belum ada apa-apa: belum dinilai
      const shift = input.shiftUntuk(k.id, t);
      const hari = perHari.get(t)!;

      if (shift) {
        r.terjadwal++;
        hari.terjadwal++;
      }
      if (a?.masuk) {
        const menit = a.pulang ? Math.max(0, Math.round((a.pulang.getTime() - a.masuk.getTime()) / 60_000)) : 0;
        if (a.pulang) r.menitKerja += menit;
        else if (lewat) r.tanpaPulang++;
        if (a.statusPulang === 'long') r.longShift++;
        if (a.statusPulang === 'cepat') {
          r.pulangCepat++;
          r.pulangCepatMenit += a.cepatMenit;
        }
        if (shift) {
          r.hadir++;
          hari.hadir++;
          if (a.statusMasuk === 'telat') {
            r.telat++;
            r.telatMenit += a.telatMenit;
            hari.telat++;
          } else r.tepat++;
        } else {
          r.masukLibur++;
          r.lemburMenit += menit;
        }
      } else if (i) {
        r[i.jenis]++;
        if (shift) {
          izinDiJadwal++;
          hari.izin++;
        }
      } else if (shift) {
        r.alpa++;
        hari.alpa++;
      }
    }
    const pembagi = r.terjadwal - izinDiJadwal;
    r.persenHadir = pembagi > 0 ? Math.round((r.hadir / pembagi) * 1000) / 10 : null;
    perKaryawan.set(k.id, r);
    izinTerjadwal.set(k.id, izinDiJadwal);
  }

  const total = rekapKosong();
  let izinTotal = 0;
  for (const [id, r] of perKaryawan) {
    for (const key of Object.keys(total) as (keyof Rekap)[]) {
      if (key === 'persenHadir') continue;
      total[key] += r[key] as number;
    }
    izinTotal += izinTerjadwal.get(id) ?? 0;
  }
  const pembagi = total.terjadwal - izinTotal;
  total.persenHadir = pembagi > 0 ? Math.round((total.hadir / pembagi) * 1000) / 10 : null;
  return { perKaryawan, perHari: [...perHari.values()], total };
}
