import './load-env';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

/**
 * Initializes the PostgreSQL (Supabase) database by applying `supabase/schema.sql`.
 * Uses DIRECT_URL (direct connection / session pooler) when available, falling back to DATABASE_URL.
 */
async function main() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('[db:init] Missing DIRECT_URL or DATABASE_URL in environment.');
    process.exit(1);
  }

  const schemaPath = path.join(process.cwd(), 'supabase', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const isLocal =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

  const pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  try {
    console.log('[db:init] Applying supabase/schema.sql ...');
    await pool.query(sql);
    console.log('[db:init] PostgreSQL schema applied successfully.');
  } catch (err) {
    console.error('[db:init] Failed to apply schema:', err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
