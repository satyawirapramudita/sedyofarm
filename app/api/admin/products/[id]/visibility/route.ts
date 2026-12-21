import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth';
import { audit, getDb } from '@/lib/db';
import { revalidatePublicCatalog } from '@/lib/revalidate';

const ALLOWED_INNOVATION_SLUGS = new Set([
  'complete-feed',
  'tali-medis',
  'alat-deteksi-estrus-ib',
]);

const visibilitySchema = z.object({
  visible: z.boolean(),
});

/**
 * PATCH /api/admin/products/[id]/visibility
 * Toggles public_visibility (1 = shown, 0 = hidden) for Admin-managed
 * non-cattle innovation products (Pakan, Inseminator, Tali Medis).
 *
 * @param req Incoming NextRequest with JSON body `{ visible: boolean }`
 * @param context Route params containing product `id`
 * @returns JSON response with updated visibility state or error message
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await requireRole(['super_admin']);
  if (!actor) {
    return NextResponse.json(
      { error: 'Hanya Super Admin yang dapat mengatur visibilitas produk non-sapi.' },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const body = visibilitySchema.parse(await req.json());
    const db = getDb();

    const product = (await db
      .prepare(
        `SELECT p.id, p.title_id, c.slug AS category_slug
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.id = ?`
      )
      .get(id)) as { id: string; title_id: string; category_slug: string } | undefined;

    if (!product) {
      return NextResponse.json({ error: 'Produk tidak ditemukan.' }, { status: 404 });
    }

    if (!ALLOWED_INNOVATION_SLUGS.has(product.category_slug)) {
      return NextResponse.json(
        { error: 'Opsi sembunyikan hanya berlaku untuk produk inovasi (Pakan, Inseminator, Tali Medis).' },
        { status: 400 }
      );
    }

    const nextVisibility = body.visible ? 1 : 0;
    await db
      .prepare(
        `UPDATE products
         SET public_visibility = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(nextVisibility, id);

    await audit(
      actor.id,
      body.visible ? 'product.show' : 'product.hide',
      'product',
      id,
      { categorySlug: product.category_slug, publicVisibility: nextVisibility }
    );
    revalidatePublicCatalog();

    return NextResponse.json({
      ok: true,
      id,
      public_visibility: nextVisibility,
    });
  } catch (e: any) {
    const msg = e?.issues?.[0]?.message || 'Gagal mengubah visibilitas produk.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
