import {Pool, type QueryResultRow} from 'pg';

let pool: Pool | null = null;

function getPool(): Pool {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL?.trim();
    if (!connectionString) {
      throw new Error('DATABASE_URL is required');
    }
    const needsSsl = /sslmode=(require|verify-ca|verify-full)|supabase|neon\.tech|vercel-storage/i.test(
      connectionString,
    );
    const rejectUnauthorized = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false';
    pool = new Pool({
      connectionString,
      ssl: needsSsl ? {rejectUnauthorized} : undefined,
    });
    pool.on('error', (err) => {
      // Koneksi idle bisa diputus oleh restart/failover database. Tanpa
      // listener ini, error tersebut menjadi uncaught dan mematikan proses.
      console.error('idle pg client error:', err);
    });
  }
  return pool;
}

let schemaReady: Promise<void> | null = null;

function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = getPool()
      .query(
        `CREATE TABLE IF NOT EXISTS links (
          code TEXT PRIMARY KEY,
          original_url TEXT NOT NULL,
          clicks INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        ALTER TABLE links ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
        ALTER TABLE links ADD COLUMN IF NOT EXISTS password_hash TEXT;
        ALTER TABLE links ADD COLUMN IF NOT EXISTS disabled_at TIMESTAMPTZ;
        ALTER TABLE links ADD COLUMN IF NOT EXISTS disabled_reason TEXT;
        ALTER TABLE links ADD COLUMN IF NOT EXISTS abuse_reviewed_at TIMESTAMPTZ;
        CREATE TABLE IF NOT EXISTS rate_limits (
          client_key TEXT PRIMARY KEY,
          window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
          count INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS rate_limits_window_start_idx
          ON rate_limits (window_start);
        CREATE INDEX IF NOT EXISTS links_lower_code_idx
          ON links (lower(code));
        CREATE TABLE IF NOT EXISTS abuse_reports (
          id BIGSERIAL PRIMARY KEY,
          code TEXT NOT NULL,
          reason TEXT NOT NULL,
          details TEXT NOT NULL DEFAULT '',
          reporter_key TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS abuse_reports_code_idx
          ON abuse_reports (lower(code))`,
      )
      .then(() => undefined)
      .catch((err) => {
        schemaReady = null;
        throw err;
      });
  }
  return schemaReady;
}

export interface LinkRecord {
  code: string;
  originalUrl: string;
  clicks: number;
  createdAt: string;
  expiresAt?: string | null;
  passwordHash?: string | null;
  disabledAt?: string | null;
  disabledReason?: string | null;
}

interface LinkRow extends QueryResultRow {
  code: string;
  original_url: string;
  clicks: number;
  created_at: Date | string;
  expires_at?: Date | string | null;
  password_hash?: string | null;
  disabled_at?: Date | string | null;
  disabled_reason?: string | null;
}

function toIsoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

function mapRow(row: LinkRow): LinkRecord {
  return {
    code: row.code,
    originalUrl: row.original_url,
    clicks: row.clicks,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    expiresAt: toIsoOrNull(row.expires_at),
    passwordHash: row.password_hash ?? null,
    disabledAt: toIsoOrNull(row.disabled_at),
    disabledReason: row.disabled_reason ?? null,
  };
}

export interface InsertLinkOptions {
  expiresAt?: Date | null;
  passwordHash?: string | null;
}

export async function insertLink(
  code: string,
  originalUrl: string,
  options?: InsertLinkOptions,
): Promise<LinkRecord> {
  await ensureSchema();
  const result = await getPool().query<LinkRow>(
    'INSERT INTO links (code, original_url, expires_at, password_hash) VALUES ($1, $2, $3, $4) RETURNING *',
    [
      code.toLowerCase(),
      originalUrl,
      options?.expiresAt ?? null,
      options?.passwordHash ?? null,
    ],
  );
  return mapRow(result.rows[0]);
}

export async function findLinkByCode(code: string): Promise<LinkRecord | null> {
  await ensureSchema();
  const result = await getPool().query<LinkRow>(
    'SELECT * FROM links WHERE lower(code) = lower($1) ORDER BY created_at LIMIT 1',
    [code],
  );
  return result.rows[0] ? mapRow(result.rows[0]) : null;
}

export async function incrementClicks(code: string): Promise<void> {
  await getPool().query(
    'UPDATE links SET clicks = clicks + 1 WHERE lower(code) = lower($1)',
    [code],
  );
}

export interface RateLimitRecord {
  count: number;
  windowStart: Date;
}

interface RateLimitRow extends QueryResultRow {
  count: number;
  window_start: Date | string;
}

export async function getRateLimit(
  clientKey: string,
  windowSeconds: number,
): Promise<RateLimitRecord | null> {
  await ensureSchema();
  const result = await getPool().query<RateLimitRow>(
    `SELECT count, window_start
     FROM rate_limits
     WHERE client_key = $1
       AND window_start > now() - ($2::double precision * interval '1 second')`,
    [clientKey, windowSeconds],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    count: row.count,
    windowStart: row.window_start instanceof Date ? row.window_start : new Date(row.window_start),
  };
}

export async function incrementRateLimit(
  clientKey: string,
  windowSeconds: number,
): Promise<RateLimitRecord> {
  await ensureSchema();
  const result = await getPool().query<RateLimitRow>(
    `INSERT INTO rate_limits (client_key, window_start, count)
     VALUES ($1, now(), 1)
     ON CONFLICT (client_key) DO UPDATE SET
       count = CASE
         WHEN rate_limits.window_start <= now() - ($2::double precision * interval '1 second')
           THEN 1
         ELSE rate_limits.count + 1
       END,
       window_start = CASE
         WHEN rate_limits.window_start <= now() - ($2::double precision * interval '1 second')
           THEN now()
         ELSE rate_limits.window_start
       END
     RETURNING count, window_start`,
    [clientKey, windowSeconds],
  );
  const row = result.rows[0];
  return {
    count: row.count,
    windowStart: row.window_start instanceof Date ? row.window_start : new Date(row.window_start),
  };
}

export const RATE_LIMIT_CLEANUP_BATCH_SIZE = 500;
export const RATE_LIMIT_CLEANUP_MAX_ROWS = 5000;
const RATE_LIMIT_CLEANUP_LOCK_KEY = 918273645;

export interface RateLimitCleanupOptions {
  batchSize?: number;
  maxRows?: number;
}

function positiveInteger(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isInteger(value) && value > 0 ? value : fallback;
}

export async function cleanupExpiredRateLimits(
  olderThanSeconds: number,
  options: RateLimitCleanupOptions = {},
): Promise<number> {
  await ensureSchema();

  const batchSize = positiveInteger(options.batchSize, RATE_LIMIT_CLEANUP_BATCH_SIZE);
  const maxRows = positiveInteger(options.maxRows, RATE_LIMIT_CLEANUP_MAX_ROWS);
  const client = await getPool().connect();

  let locked = false;
  try {
    const lockResult = await client.query<{locked: boolean}>(
      'SELECT pg_try_advisory_lock($1) AS locked',
      [RATE_LIMIT_CLEANUP_LOCK_KEY],
    );
    locked = lockResult.rows[0]?.locked === true;
    if (!locked) return 0;

    let deleted = 0;
    while (deleted < maxRows) {
      const currentBatchSize = Math.min(batchSize, maxRows - deleted);
      const result = await client.query(
        `DELETE FROM rate_limits
         WHERE ctid IN (
           SELECT ctid FROM rate_limits
           WHERE window_start < now() - ($1::double precision * interval '1 second')
           ORDER BY window_start
           LIMIT $2
         )`,
        [olderThanSeconds, currentBatchSize],
      );
      const deletedInBatch = result.rowCount ?? 0;
      deleted += deletedInBatch;
      if (deletedInBatch < currentBatchSize) break;
    }
    return deleted;
  } finally {
    if (locked) {
      try {
        await client.query('SELECT pg_advisory_unlock($1)', [RATE_LIMIT_CLEANUP_LOCK_KEY]);
      } catch {
        // release() below returns the session to the pool, so a lock that
        // failed to unlock survives until the session ends or the pool's
        // idle timeout closes it; it clears on its own, not immediately.
      }
    }
    client.release();
  }
}

export const DEFAULT_ABUSE_AUTO_SUSPEND_THRESHOLD = 3;

export async function insertAbuseReport(
  code: string,
  reason: string,
  details: string,
  reporterKey: string,
): Promise<void> {
  await ensureSchema();
  await getPool().query(
    'INSERT INTO abuse_reports (code, reason, details, reporter_key) VALUES ($1, $2, $3, $4)',
    [code.toLowerCase(), reason, details, reporterKey],
  );
}

/** Pelapor unik sejak admin terakhir kali mengaktifkan kembali tautan ini. */
export async function countUniqueAbuseReporters(code: string): Promise<number> {
  await ensureSchema();
  const result = await getPool().query<{total: string | number}>(
    `SELECT COUNT(DISTINCT reporter_key) AS total
     FROM abuse_reports
     WHERE lower(code) = lower($1)
       AND created_at > COALESCE(
         (SELECT MAX(abuse_reviewed_at) FROM links WHERE lower(code) = lower($1)),
         '-infinity'::timestamptz
       )`,
    [code],
  );
  return Number(result.rows[0]?.total ?? 0);
}

export async function disableLink(code: string, reason: string): Promise<boolean> {
  await ensureSchema();
  const result = await getPool().query(
    `UPDATE links
     SET disabled_at = COALESCE(disabled_at, now()),
         disabled_reason = COALESCE(NULLIF($2, ''), disabled_reason)
     WHERE lower(code) = lower($1)`,
    [code, reason.trim()],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function enableLink(code: string): Promise<boolean> {
  await ensureSchema();
  const result = await getPool().query(
    `UPDATE links
     SET disabled_at = NULL, disabled_reason = NULL, abuse_reviewed_at = now()
     WHERE lower(code) = lower($1)`,
    [code],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function recordAbuseReportAndMaybeSuspend(
  code: string,
  reason: string,
  details: string,
  reporterKey: string,
  threshold = DEFAULT_ABUSE_AUTO_SUSPEND_THRESHOLD,
): Promise<{uniqueReporters: number; autoSuspended: boolean}> {
  await insertAbuseReport(code, reason, details, reporterKey);
  const uniqueReporters = await countUniqueAbuseReporters(code);
  const resolvedThreshold =
    Number.isInteger(threshold) && threshold > 0
      ? threshold
      : DEFAULT_ABUSE_AUTO_SUSPEND_THRESHOLD;

  if (uniqueReporters >= resolvedThreshold) {
    const suspended = await disableLink(
      code,
      'Ditangguhkan otomatis karena menerima beberapa laporan penyalahgunaan.',
    );
    return {uniqueReporters, autoSuspended: suspended};
  }
  return {uniqueReporters, autoSuspended: false};
}
