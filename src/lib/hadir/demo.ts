// Karyawan contoh FIKTIF untuk demo (SEED_DEMO=on). Nama dan nomor bukan orang sungguhan.

export interface DemoKaryawan {
  nik: string;
  nama: string;
  jabatan: string;
  noHp: string;
  tglMasuk: string;
  shift: 'Pagi' | 'Sore';
  /** Peluang telat & alpa per hari kerja. */
  telat: number;
  alpa: number;
}

export const DEMO_KARYAWAN: readonly DemoKaryawan[] = [
  { nik: 'HK001', nama: 'Rudi Hartono', jabatan: 'Supervisor Operasional', noHp: '081200000101', tglMasuk: '2026-09-01', shift: 'Pagi', telat: 0.03, alpa: 0 },
  { nik: 'HK002', nama: 'Dewi Lestari', jabatan: 'Kasir', noHp: '081200000102', tglMasuk: '2026-09-01', shift: 'Pagi', telat: 0.06, alpa: 0.01 },
  { nik: 'HK003', nama: 'Agus Setiawan', jabatan: 'Barista', noHp: '081200000103', tglMasuk: '2026-09-15', shift: 'Pagi', telat: 0.12, alpa: 0.02 },
  { nik: 'HK004', nama: 'Putri Ayu', jabatan: 'Barista', noHp: '081200000104', tglMasuk: '2026-10-01', shift: 'Sore', telat: 0.08, alpa: 0.01 },
  { nik: 'HK005', nama: 'Bayu Pratama', jabatan: 'Cook', noHp: '081200000105', tglMasuk: '2026-09-01', shift: 'Pagi', telat: 0.05, alpa: 0.01 },
  { nik: 'HK006', nama: 'Nur Aini', jabatan: 'Cook Helper', noHp: '081200000106', tglMasuk: '2026-10-15', shift: 'Sore', telat: 0.1, alpa: 0.03 },
  { nik: 'HK007', nama: 'Fajar Nugroho', jabatan: 'Server', noHp: '081200000107', tglMasuk: '2026-11-01', shift: 'Sore', telat: 0.15, alpa: 0.04 },
  { nik: 'HK008', nama: 'Siti Rahma', jabatan: 'Server', noHp: '081200000108', tglMasuk: '2026-11-01', shift: 'Pagi', telat: 0.04, alpa: 0.01 },
  { nik: 'HK009', nama: 'Dedi Kurniawan', jabatan: 'Petugas Kebersihan', noHp: '081200000109', tglMasuk: '2026-09-01', shift: 'Pagi', telat: 0.07, alpa: 0.02 },
  { nik: 'HK010', nama: 'Yusuf Maulana', jabatan: 'Petugas Parkir', noHp: '081200000110', tglMasuk: '2026-09-01', shift: 'Sore', telat: 0.09, alpa: 0.02 },
  { nik: 'HK011', nama: 'Rina Marlina', jabatan: 'Kru Event', noHp: '081200000111', tglMasuk: '2026-11-15', shift: 'Sore', telat: 0.06, alpa: 0.01 },
  { nik: 'HK012', nama: 'Eko Saputra', jabatan: 'Keamanan', noHp: '081200000112', tglMasuk: '2026-09-01', shift: 'Sore', telat: 0.02, alpa: 0 },
];

/** PRNG deterministik (mulberry32) supaya data contoh sama di setiap mesin. */
export function demoRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
