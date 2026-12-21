import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { audit } from '@/lib/db';
import {
  getSiteImages,
  saveSiteImages,
  SITE_IMAGE_SLOTS,
  type SiteImageKey,
} from '@/lib/site-images';
import { uploadOptimizedImage } from '@/lib/storage';
import { revalidatePublicCms } from '@/lib/revalidate';

const VALID_KEYS = new Set<string>(SITE_IMAGE_SLOTS.map((s) => s.key));
const ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const AKSARA_DIR = path.join(process.cwd(), 'public', 'images', 'aksara');

function isValidSlotKey(key: string): key is SiteImageKey {
  return VALID_KEYS.has(key);
}

function listAvailableAksaraImages(): string[] {
  try {
    if (!fs.existsSync(AKSARA_DIR)) return [];
    return fs
      .readdirSync(AKSARA_DIR)
      .filter((f) => ALLOWED_EXTS.has(path.extname(f).toLowerCase()))
      .sort()
      .map((f) => `/images/aksara/${f}`);
  } catch {
    return [];
  }
}

/**
 * GET /api/admin/site-images
 * Super Admin only: returns all static image slots, current assignments,
 * and existing files in `public/images/aksara/`.
 */
export async function GET() {
  const actor = await requireRole(['super_admin']);
  if (!actor) {
    return NextResponse.json(
      { error: 'Akses ditolak. Fitur ini khusus Super Admin.' },
      { status: 403 }
    );
  }

  return NextResponse.json({
    slots: SITE_IMAGE_SLOTS,
    images: await getSiteImages(),
    availableFiles: listAvailableAksaraImages(),
    localPathEnabled: process.env.NODE_ENV !== 'production',
  });
}

/**
 * POST /api/admin/site-images
 * Super Admin only: assigns an image to a static website slot via:
 * 1) Multipart file upload (`slotKey` + `file`) -> uploaded to Supabase Storage
 * 2) Existing public path (`/images/...` or `/uploads/...`) or HTTPS URL
 * 3) Local filesystem image path (dev mode only) -> optimized & uploaded to Supabase Storage
 */
export async function POST(req: NextRequest) {
  const actor = await requireRole(['super_admin']);
  if (!actor) {
    return NextResponse.json(
      { error: 'Akses ditolak. Fitur ini khusus Super Admin.' },
      { status: 403 }
    );
  }

  try {
    const contentType = req.headers.get('content-type') || '';
    let slotKey = '';
    let assignedWebPath = '';

    if (contentType.includes('multipart/form-data')) {
      const fd = await req.formData();
      slotKey = String(fd.get('slotKey') || '').trim();
      const file = fd.get('file') as File | null;

      if (!isValidSlotKey(slotKey)) {
        return NextResponse.json({ error: 'Slot gambar tidak valid.' }, { status: 400 });
      }
      if (!file || file.size === 0) {
        return NextResponse.json({ error: 'File gambar wajib dipilih.' }, { status: 400 });
      }
      if (file.size > 20 * 1024 * 1024) {
        return NextResponse.json({ error: 'Ukuran file maksimal 20 MB.' }, { status: 400 });
      }

      const buf = Buffer.from(await file.arrayBuffer());
      const uploaded = await uploadOptimizedImage(buf, 'site', { maxWidth: 1440, quality: 80 });
      assignedWebPath = uploaded.url;
    } else {
      const body = (await req.json()) as { slotKey?: string; sourcePath?: string };
      slotKey = String(body.slotKey || '').trim();
      const rawSource = String(body.sourcePath || '').trim().replace(/^["']|["']$/g, '');

      if (!isValidSlotKey(slotKey)) {
        return NextResponse.json({ error: 'Slot gambar tidak valid.' }, { status: 400 });
      }
      if (!rawSource) {
        return NextResponse.json({ error: 'Path gambar tidak boleh kosong.' }, { status: 400 });
      }

      if (rawSource.startsWith('https://')) {
        assignedWebPath = rawSource;
      } else if (rawSource.startsWith('/images/') || rawSource.startsWith('/uploads/')) {
        const publicRoot = path.resolve(process.cwd(), 'public');
        const resolved = path.resolve(publicRoot, rawSource.replace(/^\/+/, ''));
        const ext = path.extname(resolved).toLowerCase();
        if (
          !resolved.startsWith(publicRoot + path.sep) ||
          !ALLOWED_EXTS.has(ext) ||
          !fs.existsSync(resolved) ||
          !fs.statSync(resolved).isFile()
        ) {
          return NextResponse.json(
            { error: `File gambar tidak ditemukan atau format tidak valid di folder public: ${rawSource}` },
            { status: 400 }
          );
        }
        assignedWebPath = '/' + path.relative(publicRoot, resolved).replace(/\\/g, '/');
      } else {
        if (process.env.NODE_ENV === 'production') {
          return NextResponse.json(
            {
              error:
                'Input path direktori lokal hanya aktif di mode development. Di production, silakan unggah file gambar langsung.',
            },
            { status: 400 }
          );
        }

        const ext = path.extname(rawSource).toLowerCase();
        if (!ALLOWED_EXTS.has(ext)) {
          return NextResponse.json(
            { error: 'Format file harus .jpg, .jpeg, .png, atau .webp.' },
            { status: 400 }
          );
        }

        if (!fs.existsSync(rawSource) || !fs.statSync(rawSource).isFile()) {
          return NextResponse.json(
            { error: `File lokal tidak ditemukan: ${rawSource}` },
            { status: 400 }
          );
        }

        const buf = fs.readFileSync(rawSource);
        const uploaded = await uploadOptimizedImage(buf, 'site', { maxWidth: 1440, quality: 80 });
        assignedWebPath = uploaded.url;
      }
    }

    const currentMap = await getSiteImages();
    const nextMap = { ...currentMap, [slotKey]: assignedWebPath };
    await saveSiteImages(nextMap, actor.id);
    revalidatePublicCms();

    await audit(actor.id, 'site_image.updated', 'site_image', slotKey, {
      assignedWebPath,
    });

    return NextResponse.json({
      ok: true,
      slotKey,
      imageUrl: assignedWebPath,
      images: nextMap,
      availableFiles: listAvailableAksaraImages(),
    });
  } catch (err: any) {
    console.error('[POST /api/admin/site-images] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Gagal memperbarui gambar section.' },
      { status: 400 }
    );
  }
}
