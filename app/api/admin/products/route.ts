import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb } from '@/lib/db';

/**
 * GET /api/admin/products
 * Lists products (cattle & non-cattle), registered farmers (sellers), and farmer partner groups
 * for the Admin / Super Admin 2-step product management flow (Pilih Peternak -> Produk Peternak).
 */
export async function GET(req: NextRequest) {
  const user = await requireRole(['admin', 'super_admin']);
  if (!user) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get('page') || 1) || 1);
  const limit = Math.min(500, Math.max(1, Number(sp.get('limit') || 200) || 200));
  const offset = (page - 1) * limit;

  const db = getDb();
  const isSuperAdmin = user.role === 'super_admin';
  const categoryClause = isSuperAdmin
    ? ''
    : `WHERE c.slug IN ('pedet-sapi', 'pejantan-sapi', 'indukan-sapi')`;

  const [totalRow, rows, sellers, partnerGroups] = await Promise.all([
    db
      .prepare(`SELECT COUNT(*) AS n FROM products p JOIN categories c ON c.id=p.category_id ${categoryClause}`)
      .get() as Promise<{ n: string | number } | undefined>,
    db
      .prepare(
        `SELECT p.*, c.slug AS category_slug, c.name_id AS category_name,
                g.name_id AS group_name,
                g.location AS group_location,
                o.display_name AS owner_name,
                o.whatsapp_number AS owner_whatsapp,
                o.contact_seller_id AS owner_seller_id,
                (SELECT url FROM product_media m WHERE m.product_id=p.id ORDER BY sort_order LIMIT 1) AS image_url,
                (SELECT destination_url FROM marketplace_links ml WHERE ml.product_id=p.id AND ml.channel='shopee' AND ml.is_active=1 LIMIT 1) AS shopee_url,
                (SELECT destination_url FROM marketplace_links ml WHERE ml.product_id=p.id AND ml.channel='tokopedia' AND ml.is_active=1 LIMIT 1) AS tokopedia_url
         FROM products p
         JOIN categories c ON c.id=p.category_id
         JOIN partner_groups g ON g.id=p.partner_group_id
         LEFT JOIN owner_profiles o ON o.id=p.owner_profile_id
         ${categoryClause}
         ORDER BY p.updated_at DESC, p.created_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(limit, offset),
    db
      .prepare(
        `SELECT u.id, u.display_name, u.partner_group_id, u.whatsapp_number, u.account_status, u.role,
                g.name_id AS group_name, g.location AS group_location
         FROM users u
         LEFT JOIN partner_groups g ON g.id = u.partner_group_id
         WHERE u.role IN ('seller', 'pending_seller')
         ORDER BY u.display_name ASC`
      )
      .all(),
    db
      .prepare(
        `SELECT id, slug, name_id, location
         FROM partner_groups
         WHERE kind = 'farmer_group'
         ORDER BY name_id ASC`
      )
      .all(),
  ]);
  const total = Number(totalRow?.n || 0);

  return NextResponse.json({
    products: rows,
    farmers: sellers,
    partnerGroups,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
