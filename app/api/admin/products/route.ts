import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb } from '@/lib/db';

/**
 * GET /api/admin/products
 * Lists products (cattle & non-cattle) for Admin / Super Admin product management
 * with optional pagination (`?page=1&limit=50`).
 */
export async function GET(req: NextRequest) {
  const user = await requireRole(['admin', 'super_admin']);
  if (!user) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get('page') || 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(sp.get('limit') || 50) || 50));
  const offset = (page - 1) * limit;

  const db = getDb();
  const [totalRow, rows] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS n FROM products`).get() as Promise<{ n: string | number } | undefined>,
    db
      .prepare(
        `SELECT p.*, c.slug AS category_slug, c.name_id AS category_name,
                g.name_id AS group_name,
                o.display_name AS owner_name,
                o.whatsapp_number AS owner_whatsapp,
                (SELECT url FROM product_media m WHERE m.product_id=p.id ORDER BY sort_order LIMIT 1) AS image_url,
                (SELECT destination_url FROM marketplace_links ml WHERE ml.product_id=p.id AND ml.channel='shopee' AND ml.is_active=1 LIMIT 1) AS shopee_url,
                (SELECT destination_url FROM marketplace_links ml WHERE ml.product_id=p.id AND ml.channel='tokopedia' AND ml.is_active=1 LIMIT 1) AS tokopedia_url
         FROM products p
         JOIN categories c ON c.id=p.category_id
         JOIN partner_groups g ON g.id=p.partner_group_id
         LEFT JOIN owner_profiles o ON o.id=p.owner_profile_id
         ORDER BY p.updated_at DESC, p.created_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(limit, offset),
  ]);
  const total = Number(totalRow?.n || 0);

  return NextResponse.json({
    products: rows,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
