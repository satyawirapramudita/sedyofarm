import { Pool, type PoolClient, type QueryResult } from 'pg';
import { randomUUID } from 'node:crypto';

declare global {
  var __sedyofarmPool: Pool | undefined;
}

/**
 * Translates positional `?` placeholders and minor SQLite idioms into standard
 * PostgreSQL `$1, $2, ...` parameterized SQL while preserving string literals.
 */
function toPostgresSql(sql: string): string {
  let normalized = sql
    .replace(/INSERT\s+OR\s+IGNORE\s+INTO/gi, 'INSERT INTO')
    .replace(/datetime\('now',\s*'-14 days'\)/gi, "NOW() - INTERVAL '14 days'")
    .replace(/date\(created_at\)/gi, "TO_CHAR(created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD')");

  // If original used INSERT OR IGNORE and has no ON CONFLICT clause, append ON CONFLICT DO NOTHING
  if (/INSERT\s+OR\s+IGNORE\s+INTO/i.test(sql) && !/ON\s+CONFLICT/i.test(normalized)) {
    normalized = `${normalized.trim().replace(/;$/, '')} ON CONFLICT DO NOTHING`;
  }

  let paramIndex = 0;
  let inSingle = false;
  let inDouble = false;
  let out = '';

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      out += ch;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      out += ch;
    } else if (ch === '?' && !inSingle && !inDouble) {
      paramIndex += 1;
      out += `$${paramIndex}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL environment variable is required. Set your Supabase PostgreSQL Transaction Pooler URL in .env.local or Vercel Environment Variables.'
    );
  }
  const isLocal =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

  return new Pool({
    connectionString,
    max: process.env.NODE_ENV === 'production' ? 5 : 10,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

export function getPool(): Pool {
  if (!global.__sedyofarmPool) {
    global.__sedyofarmPool = createPool();
  }
  return global.__sedyofarmPool;
}

export interface PreparedStatement {
  get<T = any>(...params: any[]): Promise<T | undefined>;
  all<T = any>(...params: any[]): Promise<T[]>;
  run(...params: any[]): Promise<{ changes: number }>;
}

export interface DbClient {
  prepare(sql: string): PreparedStatement;
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
}

function wrapRunner(runner: Pool | PoolClient): DbClient {
  const client: DbClient = {
    prepare(sql: string): PreparedStatement {
      const pgSql = toPostgresSql(sql);
      return {
        async get<T = any>(...params: any[]): Promise<T | undefined> {
          const res: QueryResult = await runner.query(pgSql, params);
          return res.rows[0] as T | undefined;
        },
        async all<T = any>(...params: any[]): Promise<T[]> {
          const res: QueryResult = await runner.query(pgSql, params);
          return res.rows as T[];
        },
        async run(...params: any[]): Promise<{ changes: number }> {
          const res: QueryResult = await runner.query(pgSql, params);
          return { changes: res.rowCount ?? 0 };
        },
      };
    },
    async query<T = any>(sql: string, params: any[] = []): Promise<T[]> {
      const res: QueryResult = await runner.query(toPostgresSql(sql), params);
      return res.rows as T[];
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      const pool = getPool();
      const conn = await pool.connect();
      try {
        await conn.query('BEGIN');
        const result = await fn(wrapRunner(conn));
        await conn.query('COMMIT');
        return result;
      } catch (err) {
        await conn.query('ROLLBACK');
        throw err;
      } finally {
        conn.release();
      }
    },
  };
  return client;
}

/**
 * Returns the async PostgreSQL database wrapper backed by a serverless-safe connection pool.
 */
export function getDb(): DbClient {
  return wrapRunner(getPool());
}

/**
 * Writes an audit trail entry to `audit_logs`.
 * Best-effort: logs errors without crashing primary business transactions.
 */
export async function audit(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId?: string | null,
  detail: Record<string, unknown> = {}
): Promise<void> {
  try {
    const db = getDb();
    await db
      .prepare(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, detail_json)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(randomUUID(), actorId, action, entityType, entityId || null, JSON.stringify(detail));
  } catch (err) {
    console.error('[audit] Failed to persist audit log:', err);
  }
}

/**
 * Gracefully drains and closes the shared PostgreSQL connection pool (used by CLI scripts).
 */
export async function closeDb(): Promise<void> {
  if (global.__sedyofarmPool) {
    const pool = global.__sedyofarmPool;
    global.__sedyofarmPool = undefined;
    await pool.end();
  }
}
