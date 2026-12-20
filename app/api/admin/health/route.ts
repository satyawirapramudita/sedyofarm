import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { isSupabaseStorageConfigured } from '@/lib/storage';

export async function GET() {
  const u = await requireRole(['admin', 'super_admin']);
  if (!u) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  const dbClient = getDb();
  let dbStatus = 'connected';
  let dbSize = 0;
  let recentAudit: any[] = [];

  try {
    await dbClient.prepare('SELECT 1').get();
    try {
      const sizeRow = (await dbClient.prepare(`SELECT pg_database_size(current_database()) AS bytes`).get()) as any;
      dbSize = Number(sizeRow?.bytes || 0);
    } catch {
      dbSize = 0;
    }
    recentAudit = await dbClient
      .prepare(
        `SELECT a.id, a.action, a.entity_type, a.entity_id, a.created_at, u.display_name AS actor
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.actor_id
         ORDER BY a.created_at DESC
         LIMIT 20`
      )
      .all();
  } catch {
    dbStatus = 'unavailable';
  }

  return NextResponse.json({
    database: dbStatus,
    databaseProvider: 'Supabase PostgreSQL',
    databaseBytes: dbSize,
    uploadBytes: 0,
    uploadFiles: 0,
    storageProvider: isSupabaseStorageConfigured()
      ? `Supabase Storage (${process.env.SUPABASE_STORAGE_BUCKET || 'sedyofarm-media'})`
      : 'Local filesystem (dev fallback)',
    lastChecked: new Date().toISOString(),
    recentAudit,
    externalIntegrations: {
      supabase: isSupabaseStorageConfigured(),
      google: Boolean(process.env.GOOGLE_CLIENT_ID),
      gemini: Boolean(process.env.GEMINI_API_KEY),
    },
  });
}
