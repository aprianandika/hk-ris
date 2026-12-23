// Membaca & memvalidasi Template-Data-HK-RIS.xlsx (lihat scripts/make-template.py). Murni: tidak
// menyentuh database. Semua masalah dikumpulkan per sheet/baris supaya HR bisa memperbaiki sekaligus.

import { RADIUS_MAX_M, RADIUS_MIN_M } from '../hadir/aturan';
import { emailLogin, emailLoginProblem } from '../types';
import { isHHMM, isIsoDate } from '../hadir/waktu';
import { pecahanKeJam, serialKeTanggal, type Sel } from './xlsx';

export const SHEET = { shift: 'Shift', karyawan: 'Karyawan', akun: 'Akun HR', pengaturan: 'Pengaturan' } as const;

export interface ShiftImpor {
  baris: number;
  nama: string;
  mulai: string;
  selesai: string;
  toleransiMenit: number;
}

export interface KaryawanImpor {
  baris: number;
  nik: string;
  email: string;
  nama: string;
  jabatan: string;
  noHp: string | null;
  tglMasuk: string;
  /** Nama shift (dicocokkan ke shift di sheet Shift atau yang sudah ada di aplikasi). */
  shift: string | null;
  hariLibur: number | null;
}

export interface AkunImpor {
  baris: number;
  /** NIK karyawan (di sheet Karyawan atau sudah ada di aplikasi) yang diberi akses HR. */
  nik: string;
}

export interface PengaturanImpor {
  kontakData?: string;
  namaLokasi?: string;
  lat?: number;
  lng?: number;
  radiusM?: number;
  retensiHari?: number;
}

export interface HasilBaca {
  shifts: ShiftImpor[];
  karyawan: KaryawanImpor[];
  akun: AkunImpor[];
  pengaturan: PengaturanImpor;
  masalah: string[];
}

const HARI: Record<string, number | null> = { 'tidak ada': null, minggu: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6 };
const LIBUR_BAWAAN = 2; // Selasa: Hutan Kertas tutup

const teks = (v: Sel | undefined): string => (v === null || v === undefined ? '' : typeof v === 'number' ? String(v) : String(v)).trim();
const kosong = (row: Sel[] | undefined, n: number) => !row || Array.from({ length: n }, (_, i) => teks(row[i])).every((x) => x === '');
const contoh = (v: string) => /^contoh\b/i.test(v);

function jam(v: Sel | undefined): string | null {
  if (typeof v === 'number') return v >= 0 && v < 1 ? pecahanKeJam(v) : null;
  const s = teks(v).replace('.', ':');
  const m = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const out = `${m[1]!.padStart(2, '0')}:${m[2]}`;
  return isHHMM(out) ? out : null;
}

function tanggal(v: Sel | undefined): string | null {
  if (typeof v === 'number') return v > 20_000 && v < 80_000 ? serialKeTanggal(v) : null;
  const s = teks(v);
  if (isIsoDate(s)) return s;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s); // 02/01/2027 (hari/bulan/tahun)
  if (m) {
    const iso = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
    return isIsoDate(iso) ? iso : null;
  }
  return null;
}

/** Baris data mulai baris 3 (baris 1 judul, baris 2 contoh) — tapi baris CONTOH di mana pun dilewati. */
function barisData(rows: Sel[][] | undefined, ncol: number): Array<{ no: number; row: Sel[] }> {
  if (!rows) return [];
  const out: Array<{ no: number; row: Sel[] }> = [];
  rows.forEach((row, i) => {
    if (i === 0 || kosong(row, ncol) || contoh(teks(row[0]))) return;
    out.push({ no: i + 1, row });
  });
  return out;
}

export function bacaTemplate(sheets: Map<string, Sel[][]>): HasilBaca {
  const masalah: string[] = [];
  const err = (sheet: string, no: number, msg: string) => masalah.push(`${sheet} baris ${no}: ${msg}`);
  if (!sheets.has(SHEET.karyawan) && !sheets.has(SHEET.shift)) {
    return { shifts: [], karyawan: [], akun: [], pengaturan: {}, masalah: ['File ini bukan Template Data HK-RIS (sheet "Karyawan"/"Shift" tidak ditemukan). Unduh template dari halaman ini.'] };
  }

  // Shift
  const shifts: ShiftImpor[] = [];
  for (const { no, row } of barisData(sheets.get(SHEET.shift), 4)) {
    const nama = teks(row[0]);
    const mulai = jam(row[1]);
    const selesai = jam(row[2]);
    const tolRaw = teks(row[3]);
    const tol = tolRaw === '' ? 10 : Number(tolRaw);
    if (nama.length < 2 || nama.length > 40) err(SHEET.shift, no, 'nama shift 2–40 karakter');
    if (!mulai) err(SHEET.shift, no, 'jam mulai harus JJ:MM, mis. 09:00');
    if (!selesai) err(SHEET.shift, no, 'jam selesai harus JJ:MM, mis. 17:00');
    if (mulai && selesai && mulai === selesai) err(SHEET.shift, no, 'jam mulai dan selesai sama');
    if (!Number.isInteger(tol) || tol < 0 || tol > 120) err(SHEET.shift, no, 'toleransi 0–120 menit');
    if (shifts.some((s) => s.nama.toLowerCase() === nama.toLowerCase())) err(SHEET.shift, no, `nama shift "${nama}" dobel`);
    if (mulai && selesai) shifts.push({ baris: no, nama, mulai, selesai, toleransiMenit: tol });
  }

  // Karyawan
  const karyawan: KaryawanImpor[] = [];
  for (const { no, row } of barisData(sheets.get(SHEET.karyawan), 8)) {
    const nik = teks(row[0]).toUpperCase();
    const nama = teks(row[1]);
    const jabatan = teks(row[2]);
    const noHp = teks(row[3]) || null;
    const tgl = tanggal(row[4]);
    const shift = teks(row[5]) || null;
    const liburRaw = teks(row[6]).toLowerCase();
    const email = emailLogin(teks(row[7]));
    const emailSalah = email === '' ? 'email login wajib diisi (kolom H)' : emailLoginProblem(email);
    if (emailSalah) err(SHEET.karyawan, no, emailSalah);
    else if (karyawan.some((k) => k.email === email)) err(SHEET.karyawan, no, `email ${email} dobel di file`);
    if (!/^[A-Z0-9._-]{3,32}$/.test(nik)) err(SHEET.karyawan, no, `NIK "${teks(row[0])}" tidak valid (3–32 huruf/angka/titik/minus, tanpa spasi)`);
    if (nama.length < 2 || nama.length > 120) err(SHEET.karyawan, no, 'nama wajib diisi');
    if (jabatan.length < 2 || jabatan.length > 80) err(SHEET.karyawan, no, 'jabatan wajib diisi');
    if (noHp && !/^[0-9+ -]{8,20}$/.test(noHp)) err(SHEET.karyawan, no, 'nomor HP tidak valid');
    if (!tgl) err(SHEET.karyawan, no, 'tanggal mulai kerja wajib diisi (mis. 2027-01-02)');
    let hariLibur: number | null = LIBUR_BAWAAN;
    if (liburRaw !== '') {
      if (!(liburRaw in HARI)) err(SHEET.karyawan, no, `libur mingguan "${teks(row[6])}" tidak dikenal`);
      else hariLibur = HARI[liburRaw] ?? null;
    }
    if (karyawan.some((k) => k.nik === nik)) err(SHEET.karyawan, no, `NIK ${nik} dobel di file`);
    karyawan.push({ baris: no, nik, email, nama, jabatan, noHp, tglMasuk: tgl ?? '', shift, hariLibur });
  }

  // Akun HR: karyawan yang juga memegang panel HR
  const akun: AkunImpor[] = [];
  if (barisData(sheets.get('Akun HR & Owner'), 4).length > 0) {
    masalah.push('Sheet "Akun HR & Owner" adalah format lama (akun Owner tidak dipakai lagi). Unduh template terbaru dan isi sheet "Akun HR" dengan NIK karyawan.');
  }
  for (const { no, row } of barisData(sheets.get(SHEET.akun), 1)) {
    const nik = teks(row[0]).toUpperCase();
    if (!/^[A-Z0-9._-]{3,32}$/.test(nik)) err(SHEET.akun, no, 'NIK karyawan wajib diisi (sama dengan di sheet Karyawan)');
    if (akun.some((a) => a.nik === nik)) err(SHEET.akun, no, `NIK ${nik} dobel`);
    akun.push({ baris: no, nik });
  }

  // Pengaturan (kolom A = label, B = nilai)
  const pengaturan: PengaturanImpor = {};
  const rowsP = sheets.get(SHEET.pengaturan) ?? [];
  const nilai = (label: string): Sel | undefined => rowsP.find((r) => teks(r?.[0]).toLowerCase().startsWith(label))?.[1];
  const kontak = teks(nilai('penanggung jawab'));
  if (kontak) pengaturan.kontakData = kontak.slice(0, 200);
  const namaLok = teks(nilai('nama lokasi'));
  if (namaLok) pengaturan.namaLokasi = namaLok.slice(0, 80);
  const lat = Number(teks(nilai('lintang')).replace(',', '.'));
  const lng = Number(teks(nilai('bujur')).replace(',', '.'));
  if (teks(nilai('lintang')) || teks(nilai('bujur'))) {
    if (!Number.isFinite(lat) || lat < -11 || lat > 6 || !Number.isFinite(lng) || lng < 95 || lng > 141) masalah.push('Pengaturan: koordinat harus di wilayah Indonesia');
    else Object.assign(pengaturan, { lat, lng });
  }
  const radius = teks(nilai('radius'));
  if (radius) {
    const r = Number(radius);
    if (!Number.isInteger(r) || r < RADIUS_MIN_M || r > RADIUS_MAX_M) masalah.push(`Pengaturan: radius ${RADIUS_MIN_M}–${RADIUS_MAX_M} m`);
    else pengaturan.radiusM = r;
  }
  const ret = teks(nilai('masa simpan'));
  if (ret) {
    const r = Number(ret);
    if (!Number.isInteger(r) || r < 7 || r > 365) masalah.push('Pengaturan: masa simpan foto 7–365 hari');
    else pengaturan.retensiHari = r;
  }

  return { shifts, karyawan, akun, pengaturan, masalah };
}
