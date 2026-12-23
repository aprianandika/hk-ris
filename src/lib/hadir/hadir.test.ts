import { describe, expect, it } from 'vitest';
import {
  cekLokasi,
  batasPulang,
  deteksiShift,
  LOKASI_DEFAULT,
  selesaiShift,
  shiftEfektif,
  shiftLanjutan,
  statusMasuk,
  statusPulang,
  toE6,
  type Shift,
} from './aturan';
import { distanceM } from './geo';
import { rekapBulanan, statusHarian, type BarisAbsen } from './rekap';
import { addDays, monthDates, shiftMonth, weekday, wibDate, wibTime, wibToUtc } from './waktu';

const HK = { latE6: LOKASI_DEFAULT.latE6, lngE6: LOKASI_DEFAULT.lngE6 };
/** Geser ke utara sejauh ±meter (1° lintang ≈ 111.195 m). */
const utara = (m: number) => ({ latE6: HK.latE6 + Math.round((m / 111_195) * 1e6), lngE6: HK.lngE6 });

const PAGI: Shift = { id: 1, nama: 'Pagi', mulai: '09:00', selesai: '17:00', toleransiMenit: 10, aktif: true };
const SORE: Shift = { id: 2, nama: 'Sore', mulai: '14:00', selesai: '22:00', toleransiMenit: 10, aktif: true };
const MALAM: Shift = { id: 3, nama: 'Malam', mulai: '22:00', selesai: '06:00', toleransiMenit: 10, aktif: true };
const SHIFTS = new Map([PAGI, SORE, MALAM].map((s) => [s.id, s]));
const at = (date: string, hhmm: string) => wibToUtc(date, hhmm);

describe('waktu WIB', () => {
  it('tanggal & jam WIB dari instan UTC', () => {
    const d = new Date('2026-12-06T18:30:00Z'); // 01:30 WIB tgl 7
    expect(wibDate(d)).toBe('2026-12-07');
    expect(wibTime(d)).toBe('01:30');
    expect(at('2026-12-07', '09:00').toISOString()).toBe('2026-12-07T02:00:00.000Z');
  });
  it('kalender bulan', () => {
    expect(monthDates('2027-02')).toHaveLength(28);
    expect(monthDates('2028-02')).toHaveLength(29);
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(weekday('2026-12-08')).toBe(2); // Selasa
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('geofence Hutan Kertas', () => {
  it('jarak ke titik sendiri 0 m; 200 m dan 300 m ke utara terukur', () => {
    expect(distanceM(HK, HK)).toBe(0);
    expect(Math.abs(distanceM(HK, utara(200)) - 200)).toBeLessThanOrEqual(1);
    expect(Math.abs(distanceM(HK, utara(300)) - 300)).toBeLessThanOrEqual(1);
  });
  it('radius 250 m: 200 m diterima, 300 m ditolak "luar"', () => {
    expect(cekLokasi(LOKASI_DEFAULT, utara(200), 20)).toMatchObject({ ok: true });
    expect(cekLokasi(LOKASI_DEFAULT, utara(300), 20)).toMatchObject({ ok: false, alasan: 'luar' });
  });
  it('batas radius termasuk', () => {
    const p = utara(250);
    const d = distanceM(HK, p);
    expect(cekLokasi({ ...LOKASI_DEFAULT, radiusM: d }, p, 10).ok).toBe(true);
  });
  it('akurasi buruk ditolak lebih dulu, walau posisinya di dalam area', () => {
    expect(cekLokasi(LOKASI_DEFAULT, HK, 101)).toMatchObject({ ok: false, alasan: 'akurasi', akurasiM: 101 });
    expect(cekLokasi(LOKASI_DEFAULT, HK, 100).ok).toBe(true);
    expect(cekLokasi(LOKASI_DEFAULT, HK, Number.NaN).ok).toBe(false);
  });
  it('toE6 membulatkan ke mikroderajat', () => {
    expect(toE6(-6.3633882)).toBe(-6363388);
    expect(toE6(107.3316122)).toBe(107331612);
  });
});

describe('shift & status', () => {
  const k = { id: 7, shiftBawaanId: 1, hariLibur: 2 };
  it('shift efektif: bawaan, libur mingguan Selasa, dan pengecualian HR', () => {
    expect(shiftEfektif(k, '2026-12-07', undefined, SHIFTS)).toBe(PAGI); // Senin
    expect(shiftEfektif(k, '2026-12-08', undefined, SHIFTS)).toBeNull(); // Selasa
    const ex = new Map<string, number | null>([
      ['2026-12-08', 2],
      ['2026-12-09', null],
    ]);
    expect(shiftEfektif(k, '2026-12-08', ex, SHIFTS)).toBe(SORE);
    expect(shiftEfektif(k, '2026-12-09', ex, SHIFTS)).toBeNull();
    expect(shiftEfektif({ ...k, shiftBawaanId: null }, '2026-12-07', undefined, SHIFTS)).toBe('bebas');
    expect(shiftEfektif({ ...k, shiftBawaanId: null }, '2026-12-08', undefined, SHIFTS)).toBeNull(); // libur → lembur
    expect(shiftEfektif(k, '2026-12-07', undefined, new Map([[1, { ...PAGI, aktif: false }]]))).toBe('bebas');
  });
  it('telat dihitung setelah toleransi, menit dari jam mulai', () => {
    expect(statusMasuk('2026-12-07', PAGI, at('2026-12-07', '08:40'))).toEqual({ status: 'tepat', telatMenit: 0 });
    expect(statusMasuk('2026-12-07', PAGI, at('2026-12-07', '09:10'))).toEqual({ status: 'tepat', telatMenit: 0 });
    expect(statusMasuk('2026-12-07', PAGI, at('2026-12-07', '09:11'))).toEqual({ status: 'telat', telatMenit: 11 });
    expect(statusMasuk('2026-12-07', null, at('2026-12-07', '09:11')).status).toBe('libur');
  });
  it('pulang cepat dan shift lewat tengah malam', () => {
    expect(statusPulang('2026-12-07', PAGI, at('2026-12-07', '16:30'))).toEqual({ status: 'cepat', cepatMenit: 30 });
    expect(statusPulang('2026-12-07', PAGI, at('2026-12-07', '17:00'))).toEqual({ status: 'tepat', cepatMenit: 0 });
    expect(selesaiShift('2026-12-07', MALAM).toISOString()).toBe(at('2026-12-08', '06:00').toISOString());
    expect(statusPulang('2026-12-07', MALAM, at('2026-12-08', '05:00'))).toEqual({ status: 'cepat', cepatMenit: 60 });
  });
  // Jam asli Hutan Kertas: shift 1 08–18, shift 2 15–01.
  const S1: Shift = { ...PAGI, mulai: '08:00', selesai: '18:00' };
  const S2: Shift = { ...SORE, mulai: '15:00', selesai: '01:00' };
  const HKS = [S1, S2];
  const T = '2026-12-07';
  it('shift dibaca dari jam absen (±60 menit), di luar itu shift yang sedang berjalan', () => {
    const d = (jam: string) => deteksiShift(T, HKS, at(T, jam));
    expect(d('06:59')).toMatchObject({ ok: false, alasan: 'belum', bukaPukul: at(T, '07:00') });
    for (const jam of ['07:00', '08:00', '09:00', '12:00', '13:59']) expect(d(jam)).toEqual({ ok: true, shift: S1 });
    for (const jam of ['14:00', '15:00', '16:00', '23:30']) expect(d(jam)).toEqual({ ok: true, shift: S2 });
    expect(deteksiShift(T, [PAGI], at(T, '18:30'))).toEqual({ ok: false, alasan: 'lewat' });
    expect(deteksiShift(T, [{ ...S1, aktif: false }, S2], at(T, '08:00'))).toMatchObject({ ok: false, alasan: 'belum', shift: S2 });
  });
  it('dua shift sama-sama cocok: rencana HR didahulukan, tanpa rencana yang terdekat', () => {
    const X = { ...S1, id: 9, mulai: '08:40' };
    expect(deteksiShift(T, [S1, X], at(T, '08:30'))).toEqual({ ok: true, shift: X });
    expect(deteksiShift(T, [S1, X], at(T, '08:30'), S1)).toEqual({ ok: true, shift: S1 });
  });
  it('long shift hanya untuk shift 1 yang lanjut ke shift 2', () => {
    expect(shiftLanjutan(T, S1, HKS)).toBe(S2);
    expect(shiftLanjutan(T, S2, HKS)).toBeNull();
    expect(statusPulang(T, S1, at(T, '19:00'), S2).status).toBe('tepat');
    expect(statusPulang(T, S1, at(T, '23:59'), S2)).toEqual({ status: 'tepat', cepatMenit: 0 });
    expect(statusPulang(T, S1, at('2026-12-08', '00:00'), S2).status).toBe('long');
    expect(statusPulang(T, S1, at('2026-12-08', '01:00'), S2)).toEqual({ status: 'long', cepatMenit: 0 });
    expect(statusPulang(T, S2, at('2026-12-08', '03:00'), null).status).toBe('tepat');
    expect(statusPulang(T, null, at('2026-12-08', '01:00')).status).toBe('libur'); // lembur
  });
  it('lupa absen pulang: catatan kemarin tertutup saat absen shift 1 hari berikutnya dibuka', () => {
    expect(batasPulang(T, S2, HKS)).toEqual(at('2026-12-08', '07:00'));
    expect(batasPulang(T, S1, HKS)).toEqual(at('2026-12-08', '07:00'));
    expect(batasPulang(T, null, HKS)).toEqual(at('2026-12-08', '07:00'));
    expect(batasPulang(T, S2, [{ ...S1, mulai: '02:00' }, S2])).toEqual(at('2026-12-08', '02:00')); // minimal 1 jam setelah selesai
  });
});

describe('rekap', () => {
  const absen = (tanggal: string, masuk: string | null, pulang: string | null, extra: Partial<BarisAbsen> = {}): BarisAbsen => ({
    karyawanId: 1,
    tanggal,
    masuk: masuk ? at(tanggal, masuk) : null,
    pulang: pulang ? at(tanggal, pulang) : null,
    statusMasuk: masuk ? 'tepat' : null,
    statusPulang: pulang ? 'tepat' : null,
    telatMenit: 0,
    cepatMenit: 0,
    ...extra,
  });

  it('status harian', () => {
    const t = '2026-12-07';
    expect(statusHarian(t, 'bebas', undefined, undefined, at(t, '14:10'), [PAGI, SORE])).toBe('belum_mulai');
    expect(statusHarian(t, 'bebas', undefined, undefined, at(t, '14:11'), [PAGI, SORE])).toBe('belum_absen');
    expect(statusHarian(t, PAGI, undefined, undefined, at(t, '09:05'))).toBe('belum_mulai');
    expect(statusHarian(t, PAGI, undefined, undefined, at(t, '09:11'))).toBe('belum_absen');
    expect(statusHarian(t, null, undefined, undefined, at(t, '09:11'))).toBe('libur');
    expect(statusHarian(t, PAGI, undefined, { karyawanId: 1, tanggal: t, jenis: 'sakit' }, at(t, '10:00'))).toBe('sakit');
    expect(statusHarian(t, PAGI, absen(t, '09:20', null, { statusMasuk: 'telat', telatMenit: 20 }), undefined, at(t, '10:00'))).toBe('telat');
    expect(statusHarian(t, null, absen(t, '09:00', null, { statusMasuk: 'libur' }), undefined, at(t, '10:00'))).toBe('masuk_libur');
  });

  it('rekap bulanan satu minggu (Sen 30 Nov – Min 6 Des 2026), hari ini Minggu 6 Des', () => {
    const tanggal = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
    const k = { id: 1, shiftBawaanId: 1, hariLibur: 2 }; // Selasa 1 Des libur
    const res = rekapBulanan({
      tanggal,
      hariIni: '2026-12-06',
      karyawan: [{ id: 1, tglMasuk: '2026-01-01' }],
      shiftUntuk: (_id, t) => shiftEfektif(k, t, undefined, SHIFTS),
      absen: [
        absen('2026-11-30', '08:55', '17:05'), // tepat, 8j10m
        absen('2026-12-01', '09:00', '13:00', { statusMasuk: 'libur', statusPulang: 'libur' }), // masuk di hari libur
        absen('2026-12-02', '09:25', '16:00', { statusMasuk: 'telat', telatMenit: 25, statusPulang: 'cepat', cepatMenit: 60 }),
        absen('2026-12-03', '09:00', null), // lupa pulang
        // 4 Des: tanpa absen → alpa
        // 5 Des: sakit
        // 6 Des (hari ini): belum absen → belum dinilai
      ],
      izin: [{ karyawanId: 1, tanggal: '2026-12-05', jenis: 'sakit' }],
    });
    const r = res.perKaryawan.get(1)!;
    expect(r).toMatchObject({
      terjadwal: 5, // 30, 2, 3, 4, 5
      hadir: 3,
      tepat: 2,
      telat: 1,
      telatMenit: 25,
      pulangCepat: 1,
      pulangCepatMenit: 60,
      tanpaPulang: 1,
      masukLibur: 1,
      lemburMenit: 240,
      sakit: 1,
      alpa: 1,
      menitKerja: 490 + 240 + 395,
    });
    expect(r.persenHadir).toBe(75); // 3 ÷ (5 − 1)
    expect(res.total.hadir).toBe(3);
    expect(res.perHari.find((h) => h.tanggal === '2026-12-04')).toMatchObject({ terjadwal: 1, alpa: 1 });
    expect(res.perHari.find((h) => h.tanggal === '2026-12-06')).toMatchObject({ terjadwal: 0 });
  });

  it('hari sebelum tanggal masuk kerja tidak dihitung', () => {
    const res = rekapBulanan({
      tanggal: ['2026-12-02', '2026-12-03'],
      hariIni: '2026-12-04',
      karyawan: [{ id: 1, tglMasuk: '2026-12-03' }],
      shiftUntuk: () => PAGI,
      absen: [],
      izin: [],
    });
    expect(res.perKaryawan.get(1)).toMatchObject({ terjadwal: 1, alpa: 1, persenHadir: 0 });
  });
});
