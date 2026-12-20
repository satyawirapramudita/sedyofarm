import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

let cachedClient: SupabaseClient | null = null;

function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  if (!cachedClient) {
    cachedClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedClient;
}

export function isSupabaseStorageConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Optimizes an uploaded image buffer via sharp (WebP, auto-oriented, max 1600px)
 * and uploads it to the configured Supabase Storage bucket (`sedyofarm-media`).
 * Falls back to local `public/uploads` only in non-production development when
 * Supabase Storage env vars are not yet configured.
 */
export async function uploadOptimizedImage(
  inputBuffer: Buffer,
  folder: 'products' | 'activities' | 'site',
  options?: { maxWidth?: number; quality?: number }
): Promise<{ url: string; sizeBytes: number; format: 'webp'; storage: 'supabase' | 'local' }> {
  const maxWidth = options?.maxWidth ?? 1600;
  const quality = options?.quality ?? 82;

  const output = await sharp(inputBuffer)
    .rotate()
    .resize({ width: maxWidth, height: maxWidth, fit: 'inside', withoutEnlargement: true })
    .webp({ quality })
    .toBuffer();

  const filename = `${randomUUID()}.webp`;
  const objectPath = `${folder}/${filename}`;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'sedyofarm-media';

  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { error } = await supabase.storage.from(bucket).upload(objectPath, output, {
      contentType: 'image/webp',
      cacheControl: '31536000',
      upsert: false,
    });
    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }
    const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath);
    return {
      url: data.publicUrl,
      sizeBytes: output.length,
      format: 'webp',
      storage: 'supabase',
    };
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Supabase Storage belum dikonfigurasi (NEXT_PUBLIC_SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY wajib diisi di production).'
    );
  }

  const dir = path.join(process.cwd(), 'public', 'uploads');
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, filename), output);
  return {
    url: `/uploads/${filename}`,
    sizeBytes: output.length,
    format: 'webp',
    storage: 'local',
  };
}
