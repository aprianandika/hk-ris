import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { RowDataPacket } from 'mysql2/promise';
import { emailLogin, ROLES, type Role } from '@/lib/types';
import { parseSqlTime, pool, sqlTime } from './pool';

// Password di-hash dengan scrypt bawaan Node (tanpa paket tambahan). Sesi = token acak di cookie;
// database hanya menyimpan hash SHA-256 token, sehingga isi tabel sesi tidak bisa dipakai login.

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: { N: number; r: number; p: number }) => Promise<Buffer>;
const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 64;

export const SESSION_HOURS = 12;
export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEY_LEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, n, r, p, salt, hash] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const key = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length, { N: Number(n), r: Number(r), p: Number(p) });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** Dipakai saat username tidak dikenal, supaya waktu respons sama dengan password salah. */
const DUMMY_HASH = 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(KEY_LEN).toString('base64');
export async function burnPasswordCheck(password: string): Promise<void> {
  await verifyPassword(password, DUMMY_HASH);
}

export function passwordProblem(password: string): string | undefined {
  if (password.length < 8) return 'Password minimal 8 karakter';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Password harus berisi huruf dan angka';
  return undefined;
}

/** Karyawan masuk dengan PIN 6 angka; PIN yang terlalu mudah ditebak ditolak. */
export function pinProblem(pin: string): string | undefined {
  if (!/^\d{6}$/.test(pin)) return 'PIN harus 6 angka';
  if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'PIN terlalu mudah ditebak (angka sama/berurutan)';
  return undefined;
}

/** Aturan rahasia sesuai peran: karyawan pakai PIN, HR/Owner pakai password. */
export function secretProblem(role: Role, secret: string): string | undefined {
  return role === 'karyawan' ? pinProblem(secret) : passwordProblem(secret);
}

/** PIN sementara 6 angka acak yang lolos pinProblem. */
export function temporaryPin(): string {
  for (;;) {
    const pin = String(randomInt(1_000_000)).padStart(6, '0');
    if (!pinProblem(pin)) return pin;
  }
}

/** Password sementara 10 karakter tanpa huruf yang mudah tertukar (0/O, 1/l/I). */
export function temporaryPassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = letters + digits;
  const chars = [letters[randomInt(letters.length)]!, digits[randomInt(digits.length)]!];
  while (chars.length < 10) chars.push(all[randomInt(all.length)]!);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}

export function normalizeUsername(username: string): string {
  return emailLogin(username);
}

export interface User {
  id: number;
  username: string;
  name: string;
  title: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
  failedAttempts: number;
  lockedUntil?: Date;
  passwordHash: string;
}

function toUser(r: RowDataPacket): User {
  const locked = parseSqlTime(r.locked_until as string | null);
  return {
    id: Number(r.id),
    username: String(r.username),
    name: String(r.name),
    title: String(r.title),
    role: (ROLES as readonly string[]).includes(String(r.role)) ? (r.role as Role) : 'karyawan',
    active: Number(r.active) === 1,
    mustChangePassword: Number(r.must_change_password) === 1,
    failedAttempts: Number(r.failed_attempts),
    passwordHash: String(r.password_hash),
    ...(locked ? { lockedUntil: locked } : {}),
  };
}

export async function userByUsername(username: string): Promise<User | undefined> {
  const [rows] = await pool().query<RowDataPacket[]>('SELECT * FROM users WHERE username = ?', [normalizeUsername(username)]);
  return rows[0] ? toUser(rows[0]) : undefined;
}

export async function userById(id: number): Promise<User | undefined> {
  const [rows] = await pool().query<RowDataPacket[]>('SELECT * FROM users WHERE id = ?', [id]);
  return rows[0] ? toUser(rows[0]) : undefined;
}

export async function allUsers(): Promise<User[]> {
  const [rows] = await pool().query<RowDataPacket[]>('SELECT * FROM users ORDER BY role, name');
  return rows.map(toUser);
}

export async function createUser(input: { username: string; name: string; title: string; role: Role }, password: string, mustChange: boolean): Promise<number> {
  const [res] = await pool().query<import('mysql2/promise').ResultSetHeader>(
    'INSERT INTO users (username, name, title, role, password_hash, must_change_password, active, failed_attempts, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?)',
    [normalizeUsername(input.username), input.name, input.title, input.role, await hashPassword(password), mustChange ? 1 : 0, sqlTime(new Date())],
  );
  return res.insertId;
}

export async function updateUser(id: number, input: { name: string; title: string; role: Role }): Promise<void> {
  await pool().query('UPDATE users SET name = ?, title = ?, role = ? WHERE id = ?', [input.name, input.title, input.role, id]);
}

/** Ganti email login + peran sekaligus (menjadikan HR / mengembalikan ke karyawan biasa). */
export async function setLoginPeran(id: number, username: string, role: Role): Promise<void> {
  await pool().query('UPDATE users SET username = ?, role = ? WHERE id = ?', [normalizeUsername(username), role, id]);
}

/** Ganti password; sesi lain milik pengguna itu diakhiri. */
export async function setPassword(userId: number, password: string, mustChange: boolean, keepToken?: string): Promise<void> {
  await pool().query(
    'UPDATE users SET password_hash = ?, must_change_password = ?, failed_attempts = 0, locked_until = NULL, password_changed_at = ? WHERE id = ?',
    [await hashPassword(password), mustChange ? 1 : 0, sqlTime(new Date()), userId],
  );
  if (keepToken) await pool().query('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [userId, tokenHash(keepToken)]);
  else await pool().query('DELETE FROM sessions WHERE user_id = ?', [userId]);
}

export async function setActive(userId: number, active: boolean): Promise<void> {
  await pool().query('UPDATE users SET active = ? WHERE id = ?', [active ? 1 : 0, userId]);
  if (!active) await pool().query('DELETE FROM sessions WHERE user_id = ?', [userId]);
}

export async function recordFailure(user: User): Promise<void> {
  const failed = user.failedAttempts + 1;
  const lock = failed >= MAX_FAILED ? sqlTime(new Date(Date.now() + LOCK_MINUTES * 60_000)) : null;
  await pool().query('UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?', [lock ? 0 : failed, lock, user.id]);
}

export async function clearFailures(userId: number): Promise<void> {
  await pool().query('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?', [userId]);
}

// --- Sesi --------------------------------------------------------------------

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId: number, jam = SESSION_HOURS): Promise<{ token: string; expires: Date }> {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const expires = new Date(now.getTime() + jam * 3_600_000);
  await pool().query('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [
    tokenHash(token),
    userId,
    sqlTime(now),
    sqlTime(expires),
  ]);
  // Bersihkan sesi kedaluwarsa sesekali, tanpa job terjadwal.
  await pool().query('DELETE FROM sessions WHERE expires_at < ?', [sqlTime(now)]);
  return { token, expires };
}

/** Pengguna aktif pemilik token sesi yang belum kedaluwarsa. */
export async function userForSession(token: string): Promise<User | undefined> {
  const [rows] = await pool().query<RowDataPacket[]>(
    'SELECT u.*, s.expires_at AS session_expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?',
    [tokenHash(token)],
  );
  const r = rows[0];
  if (!r || Number(r.active) !== 1) return undefined;
  const expires = parseSqlTime(r.session_expires as string);
  if (!expires || expires.getTime() < Date.now()) return undefined;
  return toUser(r);
}

export async function deleteSession(token: string): Promise<void> {
  await pool().query('DELETE FROM sessions WHERE token_hash = ?', [tokenHash(token)]);
}
