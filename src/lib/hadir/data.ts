// Gabungan data untuk halaman: jadwal efektif, papan hari ini, dan rekap bulanan. Hanya server.

import { absenAntara, getPengaturan, hapusFotoSebelum, izinAntara, lastPurgeDate, listKaryawan, listShifts, pengecualianAntara, setLastPurgeDate, audit, type Absen, type Izin, type Karyawan } from '@/lib/db/repo';
import { shiftEfektif, type JadwalHari, type Shift } from './aturan';
import { rekapBulanan, statusHarian, type HariRekap, type Rekap, type StatusHarian } from './rekap';
import { addDays, monthDates, now, wibDate } from './waktu';

export interface Konteks {
  karyawan: Karyawan[];
  shifts: Shift[];
  shiftById: Map<number, Shift>;
  shiftUntuk: (karyawanId: number, tanggal: string) => JadwalHari;
}

/** Jadwal efektif semua karyawan aktif (atau satu karyawan) untuk rentang tanggal. */
export async function konteksJadwal(dari: string, sampai: string, opts: { termasukNonaktif?: boolean } = {}): Promise<Konteks> {
  const [karyawan, shifts, pengecualian] = await Promise.all([listKaryawan(opts), listShifts(), pengecualianAntara(dari, sampai)]);
  const shiftById = new Map(shifts.map((s) => [s.id, s]));
  const byId = new Map(karyawan.map((k) => [k.id, k]));
  return {
    karyawan,
    shifts,
    shiftById,
    shiftUntuk: (id, t) => {
      const k = byId.get(id);
      return k ? shiftEfektif(k, t, pengecualian.get(id), shiftById) : null;
    },
  };
}

export interface BarisHariIni {
  karyawan: Karyawan;
  jadwal: JadwalHari;
  absen: Absen | undefined;
  izin: Izin | undefined;
  status: StatusHarian;
}

export interface PapanHariIni {
  tanggal: string;
  baris: BarisHariIni[];
  hitung: Record<StatusHarian, number>;
}

/** Papan satu hari; bawaan hari ini. Untuk hari yang sudah lewat, 'belum_absen' berarti tidak absen. */
export async function papanHariIni(tanggal = wibDate(now())): Promise<PapanHariIni> {
  const saat = now();
  const [ctx, absen, izin] = await Promise.all([konteksJadwal(tanggal, tanggal), absenAntara(tanggal, tanggal), izinAntara(tanggal, tanggal)]);
  const absenBy = new Map(absen.map((a) => [a.karyawanId, a]));
  const izinBy = new Map(izin.map((i) => [i.karyawanId, i]));
  const hitung: Record<StatusHarian, number> = { hadir: 0, telat: 0, masuk_libur: 0, izin: 0, sakit: 0, cuti: 0, libur: 0, belum_mulai: 0, belum_absen: 0 };
  const baris = ctx.karyawan
    .filter((k) => k.tglMasuk <= tanggal)
    .map((k) => {
      const jadwal = ctx.shiftUntuk(k.id, tanggal);
      const a = absenBy.get(k.id);
      const i = izinBy.get(k.id);
      const status = statusHarian(tanggal, jadwal, a, i, saat, ctx.shifts);
      hitung[status]++;
      return { karyawan: k, jadwal, absen: a, izin: i, status };
    });
  const urut: StatusHarian[] = ['belum_absen', 'telat', 'hadir', 'masuk_libur', 'belum_mulai', 'sakit', 'izin', 'cuti', 'libur'];
  baris.sort((a, b) => urut.indexOf(a.status) - urut.indexOf(b.status) || a.karyawan.nama.localeCompare(b.karyawan.nama));
  return { tanggal, baris, hitung };
}

export interface RekapBulan {
  bulan: string;
  hariIni: string;
  karyawan: Karyawan[];
  perKaryawan: Map<number, Rekap>;
  perHari: HariRekap[];
  total: Rekap;
}

/** Rekap satu bulan "YYYY-MM"; karyawan nonaktif ikut bila punya data di bulan itu. */
export async function rekapUntukBulan(bulan: string, empId?: number): Promise<RekapBulan> {
  const tanggal = monthDates(bulan);
  const dari = tanggal[0]!;
  const sampai = tanggal[tanggal.length - 1]!;
  const hariIni = wibDate(now());
  const [ctx, absen, izin] = await Promise.all([
    konteksJadwal(dari, sampai, { termasukNonaktif: true }),
    absenAntara(dari, sampai, empId),
    izinAntara(dari, sampai, empId),
  ]);
  const punyaData = new Set([...absen.map((a) => a.karyawanId), ...izin.map((i) => i.karyawanId)]);
  const karyawan = ctx.karyawan.filter((k) => (empId ? k.id === empId : k.aktif || punyaData.has(k.id)) && k.tglMasuk <= sampai);
  const res = rekapBulanan({ tanggal, hariIni, karyawan, shiftUntuk: ctx.shiftUntuk, absen, izin });
  return { bulan, hariIni, karyawan, ...res };
}

/**
 * Retensi foto: hapus selfie yang lebih tua dari masa simpan. Dipanggil malas (maksimal sekali
 * sehari saat aplikasi dipakai) dan lewat /api/cron/purge.
 */
export async function bersihkanFoto(paksa = false): Promise<number | undefined> {
  const hariIni = wibDate(now());
  if (!paksa && (await lastPurgeDate()) === hariIni) return undefined;
  await setLastPurgeDate(hariIni);
  const { retensiFotoHari } = await getPengaturan();
  const batas = new Date(`${addDays(hariIni, -retensiFotoHari)}T00:00:00+07:00`);
  const n = await hapusFotoSebelum(batas);
  if (n > 0) await audit(null, 'foto.hapus_otomatis', `${n} foto`, `lebih tua dari ${retensiFotoHari} hari`);
  return n;
}
