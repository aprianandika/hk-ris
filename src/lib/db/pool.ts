import mysql from 'mysql2/promise';

// Satu pool per proses. Tanggal dikembalikan sebagai string (YYYY-MM-DD) agar tidak bergeser
// zona waktu; DATETIME disimpan dalam UTC.
const holder = globalThis as unknown as { __hkPool?: mysql.Pool };

function options(): mysql.PoolOptions {
  const common: mysql.PoolOptions = {
    dateStrings: true,
    timezone: 'Z',
    charset: 'utf8mb4',
    connectionLimit: Number(process.env.DB_POOL_SIZE ?? 5),
    waitForConnections: true,
  };
  if (process.env.DATABASE_URL) return { ...common, uri: process.env.DATABASE_URL };
  return {
    ...common,
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 3306),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  };
}

export function pool(): mysql.Pool {
  holder.__hkPool ??= mysql.createPool(options());
  return holder.__hkPool;
}

export type Conn = mysql.PoolConnection;

/** Jalankan fn dalam satu transaksi; rollback bila gagal. */
export async function transaction<T>(fn: (conn: Conn) => Promise<T>): Promise<T> {
  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (err) {
    await conn.rollback().catch(() => undefined);
    throw err;
  } finally {
    conn.release();
  }
}

/** Format DATETIME UTC untuk MySQL. */
export function sqlTime(d: Date): string {
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

export function parseSqlTime(v: string | null | undefined): Date | undefined {
  return v ? new Date(`${v.replace(' ', 'T')}Z`) : undefined;
}
