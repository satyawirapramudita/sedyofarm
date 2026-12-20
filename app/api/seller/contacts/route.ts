import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb } from '@/lib/db';

/**
 * Masks an Indonesian phone number for safe display in contact search results,
 * keeping prefix and last 4 digits visible without exposing raw numbers in bulk.
 */
function maskPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const cleaned = phone.trim();
  if (cleaned.length <= 7) return '***';
  return `${cleaned.slice(0, 5)}••••${cleaned.slice(-4)}`;
}

/**
 * GET /api/seller/contacts?q=<query>
 * Authenticated endpoint for sellers/admins to search active seller AND admin accounts
 * from the database to assign as a cattle listing's Contact Person.
 */
export async function GET(req: NextRequest) {
  const user = await requireRole(['seller', 'admin', 'super_admin']);
  if (!user) {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  try {
    const rawQuery = (req.nextUrl.searchParams.get('q') || '').trim().slice(0, 60);
    const db = getDb();

    const params: string[] = [];
    // Sellers don't need themselves in "other contact" search; Admins can also pick themselves
    const excludeSelfSql = user.role === 'seller' ? 'AND u.id != ?' : '';
    if (user.role === 'seller') params.push(user.id);

    let searchSql = '';
    if (rawQuery.length > 0) {
      const like = `%${rawQuery}%`;
      searchSql = `AND (u.display_name ILIKE ? OR COALESCE(u.email, '') ILIKE ? OR COALESCE(g.name_id, '') ILIKE ? OR u.role ILIKE ?)`;
      params.push(like, like, like, like);
    }

    const rows = (await db
      .prepare(
        `SELECT u.id, u.display_name, u.role, u.whatsapp_number, u.partner_group_id,
                CASE
                  WHEN g.name_id IS NOT NULL THEN g.name_id
                  WHEN u.role IN ('admin', 'super_admin') THEN 'Tim Admin Aksara FKH UGM'
                  ELSE 'Kelompok belum ditetapkan'
                END AS partner_group_name
         FROM users u
         LEFT JOIN partner_groups g ON g.id = u.partner_group_id
         WHERE u.role IN ('seller', 'admin', 'super_admin')
           AND u.account_status = 'active'
           ${excludeSelfSql}
           ${searchSql}
         ORDER BY
           CASE WHEN u.partner_group_id = ? THEN 0 WHEN u.role IN ('admin', 'super_admin') THEN 1 ELSE 2 END,
           u.display_name ASC
         LIMIT 15`
      )
      .all(...params, user.partnerGroupId || '')) as Array<{
      id: string;
      display_name: string;
      role: string;
      whatsapp_number: string | null;
      partner_group_id: string | null;
      partner_group_name: string;
    }>;

    const sellers = rows.map((r) => ({
      id: r.id,
      displayName: r.display_name,
      role: r.role,
      roleLabel: r.role === 'super_admin' ? 'Super Admin' : r.role === 'admin' ? 'Admin' : 'Peternak',
      partnerGroupId: r.partner_group_id,
      partnerGroupName: r.partner_group_name,
      whatsappMasked: maskPhone(r.whatsapp_number),
      hasWhatsapp: Boolean(r.whatsapp_number && r.whatsapp_number.trim().length >= 9),
    }));

    return NextResponse.json({ sellers, count: sellers.length });
  } catch (err) {
    console.error('[GET /api/seller/contacts] Failed to query contact accounts:', err);
    return NextResponse.json({ error: 'Gagal mencari akun penjual atau admin.' }, { status: 500 });
  }
}
