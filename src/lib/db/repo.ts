// Akses data HK-RIS: SQL biasa lewat mysql2. Setiap fungsi menerima koneksi opsional (q) supaya
// bisa dipakai di dalam transaksi. Tidak ada cache: data dibaca per request.

import { randomBytes } from 'node:crypto';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { LOKASI_DEFAULT, type JadwalKaryawan, type Lokasi, type Shift, type StatusMasuk, type StatusPulang } from '@/lib/hadir/aturan';
import type { BarisAbsen, BarisIzin, JenisIzin } from '@/lib/hadir/rekap';
import { parseSqlTime, pool, sqlTime, type Conn } from './pool';

type Q = Pool | Conn;
const db = (q?: Q): Q => q ?? pool();

// ── Pengaturan ──────────────────────────────────────────────────────────────────────────────

export interface Pengaturan {
  lokasi: Lokasi;
  retensiFotoHari: number;
  /** Nama/kontak penanggung jawab data pribadi, tampil di pemberitahuan privasi. */
  kontakData: string;
}

export const RETENSI_DEFAULT = 30;

const KEYS = {
  nama: 'lokasi.nama',
  lat: 'lokasi.lat_e6',
  lng: 'lokasi.lng_e6',
  radius: 'lokasi.radius_m',
  akurasi: 'lokasi.akurasi_maks_m',
  retensi: 'foto.retensi_hari',
  kontak: 'privasi.kontak',
  purge: 'foto.purge_terakhir',
  uji: 'uji.lokasi_sampai',
} as const;

async function settingsMap(q?: Q): Promise<Map<string, string>> {
  const [rows] = await db(q).query<RowDataPacket[]>('SELECT k, v FROM settings');
  return new Map(rows.map((r) => [String(r.k), String(r.v)]));
}

const numOr = (v: string | undefined, d: number) => (v !== undefined && Number.isFinite(Number(v)) ? Number(v) : d);

export async function getPengaturan(q?: Q): Promise<Pengaturan> {
  const m = await settingsMap(q);
  return {
    lokasi: {
      nama: m.get(KEYS.nama) ?? LOKASI_DEFAULT.nama,
      latE6: numOr(m.get(KEYS.lat), LOKASI_DEFAULT.latE6),
      lngE6: numOr(m.get(KEYS.lng), LOKASI_DEFAULT.lngE6),
      radiusM: numOr(m.get(KEYS.radius), LOKASI_DEFAULT.radiusM),
      akurasiMaksM: numOr(m.get(KEYS.akurasi), LOKASI_DEFAULT.akurasiMaksM),
    },
    retensiFotoHari: numOr(m.get(KEYS.retensi), RETENSI_DEFAULT),
    kontakData: m.get(KEYS.kontak) ?? 'HR Hutan Kertas',
  };
}

async function setSetting(k: string, v: string, q?: Q): Promise<void> {
  await db(q).query('INSERT INTO settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [k, v]);
}

export async function savePengaturan(p: Pengaturan, q?: Q): Promise<void> {
  await setSetting(KEYS.nama, p.lokasi.nama, q);
  await setSetting(KEYS.lat, String(p.lokasi.latE6), q);
  await setSetting(KEYS.lng, String(p.lokasi.lngE6), q);
  await setSetting(KEYS.radius, String(p.lokasi.radiusM), q);
  await setSetting(KEYS.akurasi, String(p.lokasi.akurasiMaksM), q);
  await setSetting(KEYS.retensi, String(p.retensiFotoHari), q);
  await setSetting(KEYS.kontak, p.kontakData, q);
}

/** Lama mode uji lokasi; mati sendiri supaya tidak tertinggal menyala saat dipakai karyawan. */
export const UJI_LOKASI_JAM = 2;

/** Batas waktu mode uji (absen tanpa cek lokasi), atau undefined bila mati/kedaluwarsa. */
export async function ujiLokasiSampai(saat: Date, q?: Q): Promise<Date | undefined> {
  const t = Number((await settingsMap(q)).get(KEYS.uji) ?? 0);
  return t > saat.getTime() ? new Date(t) : undefined;
}

export async function setUjiLokasi(sampai: Date | null): Promise<void> {
  await setSetting(KEYS.uji, String(sampai?.getTime() ?? 0));
}

export async function lastPurgeDate(): Promise<string | undefined> {
  return (await settingsMap()).get(KEYS.purge);
}

export async function setLastPurgeDate(date: string): Promise<void> {
  await setSetting(KEYS.purge, date);
}

// ── Shift ───────────────────────────────────────────────────────────────────────────────────

function toShift(r: RowDataPacket): Shift {
  return {
    id: Number(r.id),
    nama: String(r.name),
    mulai: String(r.start_time),
    selesai: String(r.end_time),
    toleransiMenit: Number(r.tolerance_min),
    aktif: Number(r.active) === 1,
  };
}

export async function listShifts(q?: Q): Promise<Shift[]> {
  const [rows] = await db(q).query<RowDataPacket[]>('SELECT * FROM shifts ORDER BY active DESC, start_time, name');
  return rows.map(toShift);
}

export async function saveShift(s: Omit<Shift, 'id'>, id?: number, q?: Q): Promise<number> {
  const vals = [s.nama, s.mulai, s.selesai, s.toleransiMenit, s.aktif ? 1 : 0];
  if (id) {
    await db(q).query('UPDATE shifts SET name = ?, start_time = ?, end_time = ?, tolerance_min = ?, active = ? WHERE id = ?', [...vals, id]);
    return id;
  }
  const [res] = await db(q).query<ResultSetHeader>('INSERT INTO shifts (name, start_time, end_time, tolerance_min, active) VALUES (?, ?, ?, ?, ?)', vals);
  return res.insertId;
}

// ── Karyawan ────────────────────────────────────────────────────────────────────────────────

export interface Karyawan extends JadwalKaryawan {
  userId: number | null;
  nik: string;
  nama: string;
  jabatan: string;
  noHp: string | null;
  tglMasuk: string;
  aktif: boolean;
  /** Akun login: harus ganti PIN sementara. */
  pinSementara: boolean;
  /** Email login (kosong bila tanpa akun). */
  email: string;
  /** true = akunnya berperan HR (password, bukan PIN). */
  hr: boolean;
  /** Id foto profil (/api/profil/<id>), null bila belum dipasang. */
  foto: string | null;
}

function toKaryawan(r: RowDataPacket): Karyawan {
  return {
    id: Number(r.id),
    userId: r.user_id === null ? null : Number(r.user_id),
    nik: String(r.nik),
    nama: String(r.name),
    jabatan: String(r.position),
    noHp: r.phone === null ? null : String(r.phone),
    tglMasuk: String(r.join_date).slice(0, 10),
    shiftBawaanId: r.default_shift_id === null ? null : Number(r.default_shift_id),
    hariLibur: r.off_day === null ? null : Number(r.off_day),
    aktif: Number(r.active) === 1,
    pinSementara: Number(r.must_change_password ?? 0) === 1,
    email: r.user_login ? String(r.user_login) : '',
    hr: r.user_role === 'hr',
    foto: r.avatar_id ? String(r.avatar_id) : null,
  };
}

const EMP_SELECT = 'SELECT e.*, u.must_change_password, u.role AS user_role, u.username AS user_login, a.id AS avatar_id FROM employees e LEFT JOIN users u ON u.id = e.user_id LEFT JOIN avatars a ON a.employee_id = e.id';

export async function listKaryawan(opts: { termasukNonaktif?: boolean } = {}, q?: Q): Promise<Karyawan[]> {
  const [rows] = await db(q).query<RowDataPacket[]>(`${EMP_SELECT} ${opts.termasukNonaktif ? '' : 'WHERE e.active = 1'} ORDER BY e.active DESC, e.name`);
  return rows.map(toKaryawan);
}

export async function getKaryawan(id: number, q?: Q): Promise<Karyawan | undefined> {
  const [rows] = await db(q).query<RowDataPacket[]>(`${EMP_SELECT} WHERE e.id = ?`, [id]);
  return rows[0] ? toKaryawan(rows[0]) : undefined;
}

export async function karyawanByUser(userId: number, q?: Q): Promise<Karyawan | undefined> {
  const [rows] = await db(q).query<RowDataPacket[]>(`${EMP_SELECT} WHERE e.user_id = ?`, [userId]);
  return rows[0] ? toKaryawan(rows[0]) : undefined;
}

export interface KaryawanInput {
  nik: string;
  nama: string;
  jabatan: string;
  noHp: string | null;
  tglMasuk: string;
  shiftBawaanId: number | null;
  hariLibur: number | null;
}

export async function nikDipakai(nik: string, exceptId?: number, q?: Q): Promise<boolean> {
  const [rows] = await db(q).query<RowDataPacket[]>('SELECT id FROM employees WHERE nik = ? AND id <> ?', [nik, exceptId ?? 0]);
  return rows.length > 0;
}

export async function insertKaryawan(k: KaryawanInput, userId: number | null, q?: Q): Promise<number> {
  const [res] = await db(q).query<ResultSetHeader>(
    'INSERT INTO employees (user_id, nik, name, position, phone, join_date, default_shift_id, off_day, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
    [userId, k.nik, k.nama, k.jabatan, k.noHp, k.tglMasuk, k.shiftBawaanId, k.hariLibur, sqlTime(new Date())],
  );
  return res.insertId;
}

export async function updateKaryawan(id: number, k: KaryawanInput, q?: Q): Promise<void> {
  await db(q).query('UPDATE employees SET nik = ?, name = ?, position = ?, phone = ?, join_date = ?, default_shift_id = ?, off_day = ? WHERE id = ?', [
    k.nik,
    k.nama,
    k.jabatan,
    k.noHp,
    k.tglMasuk,
    k.shiftBawaanId,
    k.hariLibur,
    id,
  ]);
}

export async function setKaryawanAktif(id: number, aktif: boolean, q?: Q): Promise<void> {
  await db(q).query('UPDATE employees SET active = ? WHERE id = ?', [aktif ? 1 : 0, id]);
}

// ── Pengecualian jadwal ─────────────────────────────────────────────────────────────────────

/** empId → (tanggal → shiftId | null). */
export async function pengecualianAntara(dari: string, sampai: string, q?: Q): Promise<Map<number, Map<string, number | null>>> {
  const [rows] = await db(q).query<RowDataPacket[]>('SELECT employee_id, work_date, shift_id FROM schedules WHERE work_date BETWEEN ? AND ?', [dari, sampai]);
  const out = new Map<number, Map<string, number | null>>();
  for (const r of rows) {
    const id = Number(r.employee_id);
    if (!out.has(id)) out.set(id, new Map());
    out.get(id)!.set(String(r.work_date).slice(0, 10), r.shift_id === null ? null : Number(r.shift_id));
  }
  return out;
}

/** shift: angka = shift itu, null = libur, 'bawaan' = hapus pengecualian. */
export async function setPengecualian(empId: number, tanggal: string, shift: number | null | 'bawaan', q?: Q): Promise<void> {
  if (shift === 'bawaan') {
    await db(q).query('DELETE FROM schedules WHERE employee_id = ? AND work_date = ?', [empId, tanggal]);
    return;
  }
  await db(q).query('INSERT INTO schedules (employee_id, work_date, shift_id) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE shift_id = VALUES(shift_id)', [empId, tanggal, shift]);
}

// ── Absensi ─────────────────────────────────────────────────────────────────────────────────

export interface Absen extends BarisAbsen {
  id: number;
  shiftId: number | null;
  shiftNama: string | null;
  shiftMulai: string | null;
  shiftSelesai: string | null;
  shiftToleransi: number | null;
  masukLatE6: number | null;
  masukLngE6: number | null;
  masukAkurasiM: number | null;
  masukJarakM: number | null;
  masukFoto: string | null;
  pulangLatE6: number | null;
  pulangLngE6: number | null;
  pulangAkurasiM: number | null;
  pulangJarakM: number | null;
  pulangFoto: string | null;
  /** uji = absen lewat mode uji tanpa cek lokasi. */
  sumber: 'app' | 'manual' | 'uji';
  dikoreksiOleh: number | null;
  alasanKoreksi: string | null;
}

const n = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

function toAbsen(r: RowDataPacket): Absen {
  return {
    id: Number(r.id),
    karyawanId: Number(r.employee_id),
    tanggal: String(r.work_date).slice(0, 10),
    shiftId: n(r.shift_id),
    shiftNama: r.shift_name ?? null,
    shiftMulai: r.shift_start ?? null,
    shiftSelesai: r.shift_end ?? null,
    shiftToleransi: n(r.shift_tolerance),
    masuk: parseSqlTime(r.in_at) ?? null,
    pulang: parseSqlTime(r.out_at) ?? null,
    statusMasuk: (r.in_status as StatusMasuk | null) ?? null,
    statusPulang: (r.out_status as StatusPulang | null) ?? null,
    telatMenit: Number(r.late_min),
    cepatMenit: Number(r.early_min),
    masukLatE6: n(r.in_lat_e6),
    masukLngE6: n(r.in_lng_e6),
    masukAkurasiM: n(r.in_acc_m),
    masukJarakM: n(r.in_dist_m),
    masukFoto: r.in_photo ?? null,
    pulangLatE6: n(r.out_lat_e6),
    pulangLngE6: n(r.out_lng_e6),
    pulangAkurasiM: n(r.out_acc_m),
    pulangJarakM: n(r.out_dist_m),
    pulangFoto: r.out_photo ?? null,
    sumber: r.source === 'manual' || r.source === 'uji' ? r.source : 'app',
    dikoreksiOleh: n(r.corrected_by),
    alasanKoreksi: r.corrected_reason ?? null,
  };
}

export async function absenAntara(dari: string, sampai: string, empId?: number, q?: Q): Promise<Absen[]> {
  const [rows] = await db(q).query<RowDataPacket[]>(
    `SELECT * FROM attendance WHERE work_date BETWEEN ? AND ? ${empId ? 'AND employee_id = ?' : ''} ORDER BY work_date, employee_id`,
    empId ? [dari, sampai, empId] : [dari, sampai],
  );
  return rows.map(toAbsen);
}

export async function getAbsen(id: number, q?: Q): Promise<Absen | undefined> {
  const [rows] = await db(q).query<RowDataPacket[]>('SELECT * FROM attendance WHERE id = ?', [id]);
  return rows[0] ? toAbsen(rows[0]) : undefined;
}

export async function absenHari(empId: number, tanggal: string, q?: Q): Promise<Absen | undefined> {
  const [rows] = await db(q).query<RowDataPacket[]>('SELECT * FROM attendance WHERE employee_id = ? AND work_date = ?', [empId, tanggal]);
  return rows[0] ? toAbsen(rows[0]) : undefined;
}

/** Absen masuk terakhir yang belum ditutup, dalam rentang waktu tertentu. */
export async function absenTerbuka(empId: number, sejak: Date, q?: Q): Promise<Absen | undefined> {
  const [rows] = await db(q).query<RowDataPacket[]>(
    'SELECT * FROM attendance WHERE employee_id = ? AND in_at IS NOT NULL AND out_at IS NULL AND in_at >= ? ORDER BY in_at DESC LIMIT 1',
    [empId, sqlTime(sejak)],
  );
  return rows[0] ? toAbsen(rows[0]) : undefined;
}

export interface CatatPosisi {
  latE6: number | null;
  lngE6: number | null;
  akurasiM: number | null;
  jarakM: number | null;
  fotoId: string;
  /** Lokasi tidak lolos/tidak ada, diterima karena mode uji. */
  uji: boolean;
}

export interface SnapshotShift {
  id: number | null;
  nama: string;
  mulai: string;
  selesai: string;
  toleransiMenit: number;
}

export async function insertMasuk(
  empId: number,
  tanggal: string,
  shift: SnapshotShift | null,
  saat: Date,
  pos: CatatPosisi,
  status: { status: StatusMasuk; telatMenit: number },
  q?: Q,
): Promise<number> {
  const [res] = await db(q).query<ResultSetHeader>(
    `INSERT INTO attendance (employee_id, work_date, shift_id, shift_name, shift_start, shift_end, shift_tolerance,
       in_at, in_lat_e6, in_lng_e6, in_acc_m, in_dist_m, in_photo, in_status, late_min, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      empId,
      tanggal,
      shift?.id ?? null,
      shift?.nama ?? null,
      shift?.mulai ?? null,
      shift?.selesai ?? null,
      shift?.toleransiMenit ?? null,
      sqlTime(saat),
      pos.latE6,
      pos.lngE6,
      pos.akurasiM,
      pos.jarakM,
      pos.fotoId,
      status.status,
      status.telatMenit,
      pos.uji ? 'uji' : 'app',
    ],
  );
  return res.insertId;
}

export async function updatePulang(id: number, saat: Date, pos: CatatPosisi, status: { status: StatusPulang; cepatMenit: number }, q?: Q): Promise<boolean> {
  const [res] = await db(q).query<ResultSetHeader>(
    `UPDATE attendance SET out_at = ?, out_lat_e6 = ?, out_lng_e6 = ?, out_acc_m = ?, out_dist_m = ?, out_photo = ?, out_status = ?, early_min = ?, source = IF(?, 'uji', source)
     WHERE id = ? AND out_at IS NULL`,
    [sqlTime(saat), pos.latE6, pos.lngE6, pos.akurasiM, pos.jarakM, pos.fotoId, status.status, status.cepatMenit, pos.uji ? 1 : 0, id],
  );
  return res.affectedRows === 1;
}

/** Koreksi HR: jam masuk/pulang ditetapkan manual beserta status hasil hitung ulang. */
export async function simpanKoreksi(
  input: {
    empId: number;
    tanggal: string;
    shift: SnapshotShift | null;
    masuk: Date | null;
    pulang: Date | null;
    statusMasuk: StatusMasuk | null;
    telatMenit: number;
    statusPulang: StatusPulang | null;
    cepatMenit: number;
    oleh: number;
    alasan: string;
  },
  q?: Q,
): Promise<number> {
  const s = input.shift;
  const [res] = await db(q).query<ResultSetHeader>(
    `INSERT INTO attendance (employee_id, work_date, shift_id, shift_name, shift_start, shift_end, shift_tolerance,
       in_at, out_at, in_status, out_status, late_min, early_min, source, corrected_by, corrected_reason, corrected_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       shift_id = VALUES(shift_id), shift_name = VALUES(shift_name), shift_start = VALUES(shift_start), shift_end = VALUES(shift_end),
       shift_tolerance = VALUES(shift_tolerance), in_at = VALUES(in_at), out_at = VALUES(out_at), in_status = VALUES(in_status),
       out_status = VALUES(out_status), late_min = VALUES(late_min), early_min = VALUES(early_min),
       corrected_by = VALUES(corrected_by), corrected_reason = VALUES(corrected_reason), corrected_at = VALUES(corrected_at),
       id = LAST_INSERT_ID(id)`,
    [
      input.empId,
      input.tanggal,
      s?.id ?? null,
      s?.nama ?? null,
      s?.mulai ?? null,
      s?.selesai ?? null,
      s?.toleransiMenit ?? null,
      input.masuk ? sqlTime(input.masuk) : null,
      input.pulang ? sqlTime(input.pulang) : null,
      input.statusMasuk,
      input.statusPulang,
      input.telatMenit,
      input.cepatMenit,
      input.oleh,
      input.alasan,
      sqlTime(new Date()),
    ],
  );
  return res.insertId;
}

// ── Izin / sakit / cuti ─────────────────────────────────────────────────────────────────────

export interface Izin extends BarisIzin {
  id: number;
  catatan: string | null;
}

export async function izinAntara(dari: string, sampai: string, empId?: number, q?: Q): Promise<Izin[]> {
  const [rows] = await db(q).query<RowDataPacket[]>(
    `SELECT * FROM leaves WHERE leave_date BETWEEN ? AND ? ${empId ? 'AND employee_id = ?' : ''} ORDER BY leave_date DESC, employee_id`,
    empId ? [dari, sampai, empId] : [dari, sampai],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    karyawanId: Number(r.employee_id),
    tanggal: String(r.leave_date).slice(0, 10),
    jenis: r.kind as JenisIzin,
    catatan: r.note ?? null,
  }));
}

export async function simpanIzin(empId: number, tanggal: string, jenis: JenisIzin, catatan: string | null, oleh: number, q?: Q): Promise<void> {
  await db(q).query(
    `INSERT INTO leaves (employee_id, leave_date, kind, note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE kind = VALUES(kind), note = VALUES(note), created_by = VALUES(created_by)`,
    [empId, tanggal, jenis, catatan, oleh, sqlTime(new Date())],
  );
}

export async function hapusIzin(id: number, q?: Q): Promise<void> {
  await db(q).query('DELETE FROM leaves WHERE id = ?', [id]);
}

// ── Foto ────────────────────────────────────────────────────────────────────────────────────

export async function simpanFoto(empId: number, data: Buffer, saat: Date, q?: Q): Promise<string> {
  const id = randomBytes(16).toString('hex');
  await db(q).query('INSERT INTO photos (id, employee_id, data, bytes, created_at) VALUES (?, ?, ?, ?, ?)', [id, empId, data, data.length, sqlTime(saat)]);
  return id;
}

export async function ambilFoto(id: string, q?: Q): Promise<{ karyawanId: number; data: Buffer; dibuat: Date } | undefined> {
  const [rows] = await db(q).query<RowDataPacket[]>('SELECT employee_id, data, created_at FROM photos WHERE id = ?', [id]);
  const r = rows[0];
  if (!r) return undefined;
  return { karyawanId: Number(r.employee_id), data: r.data as Buffer, dibuat: parseSqlTime(r.created_at)! };
}

/** Hapus foto yang lebih tua dari batas; kolom foto di absensi otomatis NULL (FK SET NULL). */
export async function hapusFotoSebelum(batas: Date, q?: Q): Promise<number> {
  const [res] = await db(q).query<ResultSetHeader>('DELETE FROM photos WHERE created_at < ?', [sqlTime(batas)]);
  return res.affectedRows;
}

export async function statistikFoto(q?: Q): Promise<{ jumlah: number; bytes: number; tertua: Date | null }> {
  const [rows] = await db(q).query<RowDataPacket[]>('SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS b, MIN(created_at) AS t FROM photos');
  const r = rows[0]!;
  return { jumlah: Number(r.n), bytes: Number(r.b), tertua: parseSqlTime(r.t) ?? null };
}

export async function simpanFotoProfil(empId: number, data: Buffer, q?: Q): Promise<void> {
  await db(q).query('REPLACE INTO avatars (employee_id, id, data, updated_at) VALUES (?, ?, ?, ?)', [empId, randomBytes(16).toString('hex'), data, sqlTime(new Date())]);
}

export async function hapusFotoProfil(empId: number, q?: Q): Promise<void> {
  await db(q).query('DELETE FROM avatars WHERE employee_id = ?', [empId]);
}

export async function ambilFotoProfil(id: string, q?: Q): Promise<{ karyawanId: number; data: Buffer } | undefined> {
  const [rows] = await db(q).query<RowDataPacket[]>('SELECT employee_id, data FROM avatars WHERE id = ?', [id]);
  return rows[0] ? { karyawanId: Number(rows[0].employee_id), data: rows[0].data as Buffer } : undefined;
}

// ── Persetujuan & audit ─────────────────────────────────────────────────────────────────────

export async function sudahSetuju(userId: number, versi: number, q?: Q): Promise<Date | undefined> {
  const [rows] = await db(q).query<RowDataPacket[]>('SELECT agreed_at FROM consents WHERE user_id = ? AND version = ?', [userId, versi]);
  return rows[0] ? parseSqlTime(rows[0].agreed_at) : undefined;
}

export async function catatSetuju(userId: number, versi: number, q?: Q): Promise<void> {
  await db(q).query('INSERT IGNORE INTO consents (user_id, version, agreed_at) VALUES (?, ?, ?)', [userId, versi, sqlTime(new Date())]);
}

export async function audit(userId: number | null, action: string, target: string, detail?: string, q?: Q): Promise<void> {
  await db(q).query('INSERT INTO audit_log (user_id, action, target, detail, at) VALUES (?, ?, ?, ?, ?)', [userId, action, target.slice(0, 120), detail?.slice(0, 255) ?? null, sqlTime(new Date())]);
}

export interface BarisAudit {
  id: number;
  userNama: string | null;
  aksi: string;
  target: string;
  detail: string | null;
  saat: Date;
}

export async function daftarAudit(limit = 200, q?: Q): Promise<BarisAudit[]> {
  const [rows] = await db(q).query<RowDataPacket[]>(
    'SELECT a.*, u.name AS user_name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.at DESC, a.id DESC LIMIT ?',
    [limit],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    userNama: r.user_name ?? null,
    aksi: String(r.action),
    target: String(r.target),
    detail: r.detail ?? null,
    saat: parseSqlTime(r.at)!,
  }));
}
