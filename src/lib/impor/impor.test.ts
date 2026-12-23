import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emailLogin, emailLoginProblem } from '../types';
import { bacaTemplate } from './template';
import { bacaXlsx, pecahanKeJam, serialKeTanggal } from './xlsx';

const ROOT = join(__dirname, '..', '..', '..');

describe('xlsx minimal', () => {
  it('konversi seri tanggal & jam Excel', () => {
    expect(serialKeTanggal(46389)).toBe('2027-01-02');
    expect(pecahanKeJam(0.375)).toBe('09:00');
    expect(pecahanKeJam(0.0625)).toBe('01:30');
  });

  it('template kosong: semua sheet terbaca, baris contoh dilewati, shift bawaan ikut', () => {
    const sheets = bacaXlsx(readFileSync(join(ROOT, 'public/template/Template-Data-HK-RIS.xlsx')));
    expect([...sheets.keys()]).toEqual(['Petunjuk', 'Shift', 'Karyawan', 'Akun HR', 'Pengaturan']);
    const r = bacaTemplate(sheets);
    expect(r.masalah).toEqual([]);
    expect(r.karyawan).toEqual([]);
    expect(r.akun).toEqual([]);
    expect(r.shifts.map((s) => `${s.nama} ${s.mulai}-${s.selesai}`)).toEqual(['Pagi 09:00-17:00', 'Sore 14:00-22:00']);
    expect(r.pengaturan).toMatchObject({ namaLokasi: 'Hutan Kertas', lat: -6.3633882, lng: 107.3316122, radiusM: 250, retensiHari: 30 });
    expect(r.pengaturan.kontakData).toBeUndefined();
  });

  it('template terisi: tanggal/jam asli Excel, format tanggal Indonesia, default libur Selasa, dan error per baris', () => {
    const r = bacaTemplate(bacaXlsx(readFileSync(join(__dirname, 'fixtures/terisi.xlsx'))));
    expect(r.shifts.find((s) => s.nama === 'Event malam')).toMatchObject({ mulai: '18:00', selesai: '01:30', toleransiMenit: 15 });
    const [satu, dua, tiga] = r.karyawan;
    expect(satu).toMatchObject({ nik: 'HK101', email: 'satu@hutankertas.id', tglMasuk: '2027-01-02', shift: 'Pagi', hariLibur: 2, noHp: '081234567890' });
    expect(dua).toMatchObject({ nik: 'HK102', email: 'dua@hutankertas.id', tglMasuk: '2027-01-05', shift: 'Sore', hariLibur: null, noHp: null });
    expect(tiga).toMatchObject({ nik: 'HK103', hariLibur: 1, shift: 'Event malam' });
    expect(r.akun).toEqual([
      { baris: 3, nik: 'HK101' },
    ]);
    expect(r.pengaturan).toMatchObject({ kontakData: 'Sari (HR) · 0812-0000-0000', radiusM: 300 });
    // Baris 6 (HK 104) salah di lima tempat.
    expect(r.masalah.filter((m) => m.startsWith('Karyawan baris 6'))).toHaveLength(5);
    expect(r.masalah.every((m) => m.startsWith('Karyawan baris 6'))).toBe(true);
  });

  it('sheet akun format lama (ada Owner) ditolak, NIK HR dobel ditolak', () => {
    const lama = bacaTemplate(new Map([['Karyawan', []], ['Akun HR & Owner', [['Nama'], ['CONTOH'], ['Pemilik', 'owner.hk', 'Owner', '']]]]));
    expect(lama.masalah).toHaveLength(1);
    expect(lama.masalah[0]).toMatch(/format lama/);
    const dobel = bacaTemplate(new Map([['Karyawan', []], ['Akun HR', [['NIK'], ['CONTOH-01'], ['hk1'], ['HK1']]]]));
    expect(dobel.akun[0]).toEqual({ baris: 3, nik: 'HK1' });
    expect(dobel.masalah).toHaveLength(1);
  });

  it('email login: domain ditambahkan otomatis, domain lain ditolak', () => {
    expect(emailLogin(' Dina ')).toBe('dina@hutankertas.id');
    expect(emailLogin('Dina@HutanKertas.id')).toBe('dina@hutankertas.id');
    expect(emailLoginProblem('dina@hutankertas.id')).toBeUndefined();
    for (const x of ['dina@gmail.com', '@hutankertas.id', 'di na@hutankertas.id', 'a@b@hutankertas.id', '']) expect(emailLoginProblem(x)).toBeDefined();
  });

  it('file lain ditolak dengan pesan jelas', () => {
    expect(() => bacaXlsx(Buffer.from('bukan zip'))).toThrow(/xlsx/);
    expect(bacaTemplate(new Map([['Sheet1', [['a']]]])).masalah[0]).toMatch(/bukan Template/);
  });
});
