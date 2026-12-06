// Persiapan database saat server start: migrasi, shift bawaan, akun HR pertama dari env, dan
// data contoh bila SEED_DEMO=on. Semua langkah aman diulang (hanya jalan bila datanya belum ada).

import type { RowDataPacket } from 'mysql2/promise';
import { LOKASI_DEFAULT, shiftEfektif, statusMasuk, statusPulang, type Shift } from '@/lib/hadir/aturan';
import { DEMO_KARYAWAN, demoRng } from '@/lib/hadir/demo';
import { addDays, now, shiftMonth, wibDate, wibToUtc } from '@/lib/hadir/waktu';
import { createUser, passwordProblem, pinProblem, userByUsername } from './auth';
import { pool, sqlTime, transaction } from './pool';
import { insertKaryawan, listShifts, saveShift, simpanIzin } from './repo';
import { MIGRATIONS } from './schema';

const holder = globalThis as unknown as { __hkDbReady?: Promise<void>; __hkDbStatus?: string };

export function dbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL || process.env.DB_HOST);
}

/** Sekali per proses; bila gagal, percobaan berikutnya mengulang dari awal. */
export function ensureDb(): Promise<void> {
  if (!dbConfigured()) {
    holder.__hkDbStatus = 'belum diatur';
    return Promise.reject(new Error('Database belum diatur. Isi DB_HOST, DB_NAME, DB_USER, DB_PASSWORD (lihat README).'));
  }
  holder.__hkDbReady ??= setup().then(
    () => {
      holder.__hkDbStatus = 'ok';
    },
    (err: unknown) => {
      holder.__hkDbReady = undefined;
      holder.__hkDbStatus = `error: ${err instanceof Error ? err.message : String(err)}`;
      throw err;
    },
  );
  return holder.__hkDbReady;
}

/**
 * Data demo (karyawan fiktif, akun hr/owner) hanya untuk pengembangan. Di produksi (NODE_ENV=production)
 * diabaikan walau SEED_DEMO=on, kecuali sengaja dibuka dengan DEMO_DI_PRODUKSI=ya (mis. server uji).
 */
export function demoAktif(): boolean {
  if (process.env.SEED_DEMO !== 'on') return false;
  if (process.env.NODE_ENV === 'production' && process.env.DEMO_DI_PRODUKSI !== 'ya') {
    console.warn('[HK-RIS] SEED_DEMO=on diabaikan di produksi (data asli). Hapus variabel itu dari env hosting.');
    return false;
  }
  return true;
}

export const DEFAULT_SHIFTS: ReadonlyArray<Omit<Shift, 'id'>> = [
  { nama: 'Pagi', mulai: '09:00', selesai: '17:00', toleransiMenit: 10, aktif: true },
  { nama: 'Sore', mulai: '14:00', selesai: '22:00', toleransiMenit: 10, aktif: true },
];

async function setup(): Promise<void> {
  const conn = await pool().getConnection();
  try {
    await conn.query("SELECT GET_LOCK('hk_ris_setup', 30)");
    await conn.query('CREATE TABLE IF NOT EXISTS schema_migrations (version INT NOT NULL PRIMARY KEY, applied_at DATETIME NOT NULL)');
    const [done] = await conn.query<RowDataPacket[]>('SELECT version FROM schema_migrations');
    const applied = new Set(done.map((r) => Number(r.version)));
    for (const m of MIGRATIONS) {
      if (applied.has(m.version)) continue;
      for (const sql of m.statements) await conn.query(sql);
      await conn.query('INSERT INTO schema_migrations (version, applied_at) VALUES (?, UTC_TIMESTAMP())', [m.version]);
      console.log(`[HK-RIS] Migrasi database dijalankan: ${m.version}`);
    }
    const [sh] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM shifts');
    if (Number(sh[0]?.n) === 0) {
      for (const s of DEFAULT_SHIFTS) await saveShift(s, undefined, conn);
      console.log('[HK-RIS] Shift bawaan diisi: Pagi 09–17, Sore 14–22.');
    }
  } finally {
    await conn.query("SELECT RELEASE_LOCK('hk_ris_setup')").catch(() => undefined);
    conn.release();
  }
  await bootstrapUsers();
  if (demoAktif()) await seedDemo();
}

async function bootstrapUsers(): Promise<void> {
  const login = process.env.ADMIN_LOGIN?.trim();
  // Akun ADMIN_LOGIN selalu superadmin (juga untuk database lama yang membuatnya sebagai 'hr').
  if (login) {
    const ada = await userByUsername(login);
    if (ada && ada.role !== 'admin') {
      await pool().query("UPDATE users SET role = 'admin' WHERE id = ?", [ada.id]);
      console.log(`[HK-RIS] Akun "${login}" dijadikan Admin HR (superadmin).`);
    }
  }
  const password = process.env.ADMIN_PASSWORD ?? '';
  if (login && password) {
    const problem = passwordProblem(password);
    if (problem) console.error(`[HK-RIS] ADMIN_PASSWORD ditolak: ${problem}`);
    else if (!(await userByUsername(login))) {
      await createUser({ username: login, name: 'Admin HR', title: 'Admin HR', role: 'admin' }, password, true);
      console.log(`[HK-RIS] Akun Admin HR "${login}" dibuat; ganti password saat login pertama.`);
    }
  }
  const demoPassword = process.env.DEMO_PASSWORD ?? '';
  if (demoAktif() && demoPassword && !passwordProblem(demoPassword)) {
    let made = 0;
    if (!(await userByUsername('hr'))) {
      await createUser({ username: 'hr', name: 'Sari Wulandari', title: 'Staf HR', role: 'hr' }, demoPassword, false);
      made++;
    }
    if (!(await userByUsername('owner'))) {
      await createUser({ username: 'owner', name: 'Pemilik Hutan Kertas', title: 'Owner', role: 'owner' }, demoPassword, false);
      made++;
    }
    if (made > 0) console.log(`[HK-RIS] ${made} akun demo dibuat (hr, owner).`);
  }
}

/** Data contoh fiktif: karyawan + absensi bulan lalu s.d. kemarin. Hanya bila belum ada karyawan. */
async function seedDemo(): Promise<void> {
  const [emp] = await pool().query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM employees');
  if (Number(emp[0]?.n) > 0) return;
  const pin = process.env.DEMO_PIN ?? '';
  if (pinProblem(pin)) {
    console.error('[HK-RIS] SEED_DEMO butuh DEMO_PIN 6 angka yang tidak berurutan/sama; data contoh dilewati.');
    return;
  }
  const shifts = await listShifts();
  const byName = new Map(shifts.map((s) => [s.nama, s]));
  const shiftMap = new Map(shifts.map((s) => [s.id, s]));
  const hariIni = wibDate(now());
  const dari = `${shiftMonth(hariIni.slice(0, 7), -1)}-01`;
  const rng = demoRng(20270101);
  let absenCount = 0;

  for (const d of DEMO_KARYAWAN) {
    await transaction(async (c) => {
      const shift = byName.get(d.shift) ?? null;
      const userId = await createUser({ username: d.nik.toLowerCase(), name: d.nama, title: d.jabatan, role: 'karyawan' }, pin, false);
      const empId = await insertKaryawan(
        { nik: d.nik, nama: d.nama, jabatan: d.jabatan, noHp: d.noHp, tglMasuk: d.tglMasuk, shiftBawaanId: shift?.id ?? null, hariLibur: 2 },
        userId,
        c,
      );
      // Karyawan demo sudah menyetujui pemberitahuan privasi, supaya bisa langsung absen.
      await c.query('INSERT INTO consents (user_id, version, agreed_at) VALUES (?, 1, ?)', [userId, sqlTime(new Date())]);
      const jadwal = { id: empId, shiftBawaanId: shift?.id ?? null, hariLibur: 2 };
      for (let t = d.tglMasuk > dari ? d.tglMasuk : dari; t < hariIni; t = addDays(t, 1)) {
        const s = shiftEfektif(jadwal, t, undefined, shiftMap);
        if (!s) continue;
        const roll = rng();
        if (roll < d.alpa) continue;
        if (roll < d.alpa + 0.04) {
          await simpanIzin(empId, t, rng() < 0.6 ? 'sakit' : 'izin', 'Data contoh', userId, c);
          continue;
        }
        const telat = rng() < d.telat;
        const masukMenit = telat ? 11 + Math.floor(rng() * 35) : -25 + Math.floor(rng() * 33);
        const masuk = new Date(wibToUtc(t, s.mulai).getTime() + masukMenit * 60_000);
        const lupaPulang = rng() < 0.02;
        const cepat = rng() < 0.05;
        const pulangMenit = cepat ? -(15 + Math.floor(rng() * 60)) : Math.floor(rng() * 25);
        const selesai = wibToUtc(t, s.selesai);
        const pulang = lupaPulang ? null : new Date(selesai.getTime() + pulangMenit * 60_000);
        const sm = statusMasuk(t, s, masuk);
        const sp = pulang ? statusPulang(t, s, pulang) : null;
        const jitter = () => Math.round((rng() - 0.5) * 2600); // ±130 m
        await c.query(
          `INSERT INTO attendance (employee_id, work_date, shift_id, shift_name, shift_start, shift_end, shift_tolerance,
             in_at, in_lat_e6, in_lng_e6, in_acc_m, in_dist_m, out_at, out_lat_e6, out_lng_e6, out_acc_m, out_dist_m,
             in_status, out_status, late_min, early_min, source)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'app')`,
          [
            empId,
            t,
            s.id,
            s.nama,
            s.mulai,
            s.selesai,
            s.toleransiMenit,
            sqlTime(masuk),
            LOKASI_DEFAULT.latE6 + jitter(),
            LOKASI_DEFAULT.lngE6 + jitter(),
            8 + Math.floor(rng() * 30),
            Math.floor(rng() * 160),
            pulang ? sqlTime(pulang) : null,
            pulang ? LOKASI_DEFAULT.latE6 + jitter() : null,
            pulang ? LOKASI_DEFAULT.lngE6 + jitter() : null,
            pulang ? 8 + Math.floor(rng() * 30) : null,
            pulang ? Math.floor(rng() * 160) : null,
            sm.status,
            sp?.status ?? null,
            sm.telatMenit,
            sp?.cepatMenit ?? 0,
          ],
        );
        absenCount++;
      }
    });
  }
  console.log(`[HK-RIS] Data contoh diisi: ${DEMO_KARYAWAN.length} karyawan fiktif, ${absenCount} absensi sejak ${dari}.`);
}
