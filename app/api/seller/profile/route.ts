import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, audit } from '@/lib/db';
import { isValidIndonesianPhone, normalizeIndonesianPhone } from '@/lib/utils';
import { z } from 'zod';

/**
 * GET /api/seller/profile
 * Returns the logged-in seller's account profile.
 */
export async function GET() {
  const u = await requireRole(['seller', 'admin', 'super_admin']);
  if (!u) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  const row = await getDb()
    .prepare(`SELECT display_name, email, whatsapp_number, partner_group_id FROM users WHERE id=?`)
    .get(u.id);
  return NextResponse.json({ profile: row });
}

const schema = z.object({
  displayName: z.string().trim().min(3).max(100),
  whatsapp: z
    .string()
    .trim()
    .max(18)
    .refine((v) => !v || isValidIndonesianPhone(v), 'Nomor WhatsApp harus berupa nomor Indonesia yang valid.')
    .optional()
    .or(z.literal('')),
});

/**
 * PATCH /api/seller/profile
 * Updates the seller's display name & WhatsApp number AND automatically cascades
 * the updated contact details to ALL livestock listings where this account is the Contact Person.
 */
export async function PATCH(req: NextRequest) {
  const u = await requireRole(['seller', 'admin', 'super_admin']);
  if (!u) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  try {
    const d = schema.parse(await req.json());
    const normalizedWa = d.whatsapp ? normalizeIndonesianPhone(d.whatsapp) : null;
    const db = getDb();

    if (normalizedWa) {
      const dupWa = await db
        .prepare(`SELECT id FROM users WHERE whatsapp_number=? AND id!=?`)
        .get(normalizedWa, u.id);
      if (dupWa) {
        return NextResponse.json({ error: 'Nomor WhatsApp sudah digunakan oleh akun lain.' }, { status: 400 });
      }
    }

    const syncResult = await db.transaction(async (tx) => {
      await tx
        .prepare(`UPDATE users SET display_name=?, whatsapp_number=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
        .run(d.displayName, normalizedWa, u.id);

      // Cascade contact update to every listing whose Contact Person is this user account
      const synced = await tx
        .prepare(
          `UPDATE owner_profiles
           SET display_name = ?,
               whatsapp_number = COALESCE(?, whatsapp_number),
               updated_at = CURRENT_TIMESTAMP
           WHERE contact_seller_id = ?
              OR (contact_seller_id IS NULL AND created_by = ?)`
        )
        .run(d.displayName, normalizedWa, u.id, u.id);

      return synced.changes;
    });

    await audit(u.id, 'seller.profile_updated', 'user', u.id, { syncedListingsCount: syncResult });
    return NextResponse.json({ ok: true, syncedListingsCount: syncResult });
  } catch (e: any) {
    return NextResponse.json({ error: e?.issues?.[0]?.message || 'Profil gagal diperbarui.' }, { status: 400 });
  }
}
