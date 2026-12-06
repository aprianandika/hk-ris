// Bentuk hasil form, dipakai server action dan komponen klien. Sengaja tanpa impor server
// (cookies, database), supaya aman dibundel ke browser.

export interface FormState {
  ok: boolean;
  errors: string[];
  message?: string;
  /** Password sementara; ditampilkan sekali saja. */
  temporary?: { username: string; password: string };
}

export const INITIAL_FORM: FormState = { ok: false, errors: [] };

export const fail = (...errors: string[]): FormState => ({ ok: false, errors });
export const done = (message: string): FormState => ({ ok: true, errors: [], message });
