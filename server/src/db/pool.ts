import mysql, { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export let pool: Pool = createPool(env.activeDbName);

export function createPool(database: string): Pool {
  const p = mysql.createPool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database,
    waitForConnections: true,
    connectionLimit: 15,
    queueLimit: 0,
    timezone: 'Z',
    dateStrings: false,
    multipleStatements: false,
    allowPublicKeyRetrieval: !env.isProd,
    ssl:
      env.DB_SSL || env.DB_HOST.includes('tidbcloud.com')
        ? { minVersion: 'TLSv1.2', rejectUnauthorized: true }
        : undefined,
  });

  // Ensure every pooled connection uses UTC (+00:00) for DB clock consistency
  p.on('connection', (conn) => {
    conn.query("SET time_zone = '+00:00'");
  });

  return p;
}

export async function query<T extends RowDataPacket[]>(
  sql: string,
  params: unknown[] = []
): Promise<T> {
  const safeParams = params.map((p) => (p === undefined ? null : p));
  const [rows] = await pool.execute<T>(sql, safeParams as never[]);
  return rows;
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<ResultSetHeader> {
  const safeParams = params.map((p) => (p === undefined ? null : p));
  const [result] = await pool.execute<ResultSetHeader>(sql, safeParams as never[]);
  return result;
}

export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>
): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.query("SET time_zone = '+00:00'");
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

export async function pingDb(): Promise<boolean> {
  try {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT 1 AS ok');
    return rows.length > 0 && rows[0].ok === 1;
  } catch (err) {
    logger.error({ err }, 'Database ping failed');
    return false;
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
