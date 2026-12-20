import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth';
import { getDb, audit } from '@/lib/db';
import { ensureMainCmsPages } from '@/lib/queries';
import { revalidatePublicCms } from '@/lib/revalidate';

const MAIN_PAGE_KEYS = ['home', 'partners', 'activities', 'products'] as const;

const visibilitySchema = z.object({
  pageKey: z.enum(MAIN_PAGE_KEYS),
  isVisible: z.boolean(),
});

/**
 * GET /api/admin/cms
 * Super Admin only: returns visibility state (show/hide) of the 4 main public pages
 * (Home, Kolaborator, Kegiatan, Produk). Produk is always locked active.
 */
export async function GET() {
  const u = await requireRole(['super_admin']);
  if (!u) {
    return NextResponse.json({ error: 'Akses ditolak. Fitur CMS khusus Super Admin.' }, { status: 403 });
  }

  await ensureMainCmsPages();
  const db = getDb();
  const [rawPages, settings] = await Promise.all([
    db
      .prepare(
        `SELECT page_key, title_id, is_visible, updated_at
         FROM cms_pages
         WHERE page_key IN ('home','partners','activities','products')
         ORDER BY CASE page_key
           WHEN 'home' THEN 1
           WHEN 'partners' THEN 2
           WHEN 'activities' THEN 3
           WHEN 'products' THEN 4
           ELSE 99
         END`
      )
      .all() as Promise<Array<{ page_key: string; title_id: string; is_visible: number; updated_at?: string }>>,
    db
      .prepare(`SELECT setting_key, CASE WHEN is_sensitive=1 THEN '' ELSE setting_value END AS setting_value, is_sensitive FROM system_settings`)
      .all(),
  ]);

  const pages = rawPages.map((p) => ({
    ...p,
    is_visible: p.page_key === 'products' ? 1 : p.is_visible,
    locked: p.page_key === 'products',
  }));

  return NextResponse.json({ pages, settings });
}

/**
 * PATCH /api/admin/cms
 * Super Admin only: toggles visibility (show/hide) for Home, Kolaborator, or Kegiatan.
 * Produk cannot be disabled. Editing page text/content via CMS is disabled (hardcode edit only).
 */
export async function PATCH(req: NextRequest) {
  const u = await requireRole(['super_admin']);
  if (!u) {
    return NextResponse.json({ error: 'Akses ditolak. Fitur CMS khusus Super Admin.' }, { status: 403 });
  }

  try {
    const d = visibilitySchema.parse(await req.json());
    if (d.pageKey === 'products') {
      return NextResponse.json(
        { error: 'Halaman Produk tidak dapat dinonaktifkan karena merupakan halaman katalog utama.' },
        { status: 400 }
      );
    }

    await ensureMainCmsPages();
    const db = getDb();
    await db
      .prepare(
        `UPDATE cms_pages
         SET is_visible = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP
         WHERE page_key = ?`
      )
      .run(d.isVisible ? 1 : 0, u.id, d.pageKey);

    await audit(u.id, 'cms.visibility_toggled', 'cms_page', d.pageKey, { isVisible: d.isVisible });
    revalidatePublicCms();
    return NextResponse.json({ ok: true, pageKey: d.pageKey, isVisible: d.isVisible });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.issues?.[0]?.message || 'Gagal memperbarui visibilitas halaman.' },
      { status: 400 }
    );
  }
}

/**
 * POST /api/admin/cms
 * Explicitly disabled: CMS content editing must be performed via source code (hardcode edit).
 */
export async function POST() {
  return NextResponse.json(
    {
      error:
        'Pengeditan isi konten melalui CMS dinonaktifkan. Gunakan PATCH untuk menampilkan/menyembunyikan halaman, atau ubah konten langsung pada kode sumber (hardcode edit).',
    },
    { status: 405 }
  );
}
