import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { uploadOptimizedImage } from '@/lib/storage';
import { checkRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';

/**
 * POST /api/uploads
 * Optimizes uploaded image via sharp (WebP) and stores it in Supabase Storage (`sedyofarm-bucket`).
 */
export async function POST(req: NextRequest) {
  const user = await requireRole(['seller', 'admin', 'super_admin']);
  if (!user) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  const rl = checkRateLimit(`upload:${user.id}`, 20, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Terlalu banyak unggahan dalam waktu singkat. Coba lagi beberapa menit lagi.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
    );
  }

  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > 11 * 1024 * 1024) {
    return NextResponse.json({ error: 'Ukuran gambar maksimal 10 MB.' }, { status: 413 });
  }

  try {
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'File tidak ditemukan.' }, { status: 400 });
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return NextResponse.json({ error: 'Format file harus JPG, PNG, atau WebP.' }, { status: 415 });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'Ukuran gambar maksimal 10 MB.' }, { status: 413 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadOptimizedImage(buffer, 'products');

    return NextResponse.json({
      ok: true,
      url: uploaded.url,
      sizeBytes: uploaded.sizeBytes,
      format: uploaded.format,
      storage: uploaded.storage,
    });
  } catch (err: any) {
    console.error('[POST /api/uploads] Upload failed:', err);
    return NextResponse.json(
      { error: err?.message || 'Gagal memproses atau menyimpan gambar.' },
      { status: 500 }
    );
  }
}
