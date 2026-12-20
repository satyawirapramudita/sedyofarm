import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb } from '@/lib/db';

export async function GET() {
  const u = await requireRole(['admin', 'super_admin']);
  if (!u) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  const db = getDb();

  const [pageViews, uniqueVisitorsRow, productDetailViewsRow, outbound, byGroup, byProduct] = await Promise.all([
    db
      .prepare(
        `SELECT TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, COUNT(*)::int AS total
         FROM page_view_events
         WHERE created_at >= NOW() - INTERVAL '14 days'
         GROUP BY day
         ORDER BY day DESC`
      )
      .all(),
    db
      .prepare(
        `SELECT COUNT(DISTINCT visitor_hash)::int AS n
         FROM page_view_events
         WHERE created_at >= NOW() - INTERVAL '14 days'`
      )
      .get() as Promise<any>,
    db
      .prepare(
        `SELECT COUNT(*)::int AS n
         FROM page_view_events
         WHERE page_path LIKE '%/products/%'
           AND created_at >= NOW() - INTERVAL '14 days'`
      )
      .get() as Promise<any>,
    db
      .prepare(`SELECT channel, COUNT(*)::int AS total FROM outbound_click_events GROUP BY channel ORDER BY total DESC`)
      .all(),
    db
      .prepare(
        `SELECT g.name_id AS group_name, COUNT(e.id)::int AS total
         FROM partner_groups g
         LEFT JOIN outbound_click_events e ON e.partner_group_id=g.id
         WHERE g.kind='farmer_group'
         GROUP BY g.id, g.name_id
         ORDER BY total DESC`
      )
      .all(),
    db
      .prepare(
        `SELECT p.title_id, COUNT(e.id)::int AS total
         FROM products p
         LEFT JOIN outbound_click_events e ON e.product_id=p.id
         GROUP BY p.id, p.title_id
         ORDER BY total DESC
         LIMIT 10`
      )
      .all(),
  ]);

  return NextResponse.json({
    pageViews,
    uniqueVisitors14d: Number(uniqueVisitorsRow?.n || 0),
    productDetailViews14d: Number(productDetailViewsRow?.n || 0),
    outbound,
    byGroup,
    byProduct,
  });
}
