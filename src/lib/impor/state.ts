// Bentuk hasil impor (dipakai server action & komponen klien; tanpa impor server).

export interface Kredensial {
  nama: string;
  peran: 'Karyawan' | 'HR' | 'Owner';
  login: string;
  /** PIN/password sementara — hanya ditampilkan sekali, tidak disimpan dalam bentuk asli. */
  rahasia: string;
}

export interface ImporState {
  ok: boolean;
  errors: string[];
  message?: string;
  ringkasan?: string[];
  kredensial?: Kredensial[];
}

export const IMPOR_AWAL: ImporState = { ok: false, errors: [] };
