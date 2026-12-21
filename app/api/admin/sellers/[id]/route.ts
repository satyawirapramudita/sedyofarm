import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { requireRole } from '@/lib/auth';
import { getDb, audit } from '@/lib/db';
import { isValidIndonesianPhone, normalizeIndonesianPhone } from '@/lib/utils';
import { z } from 'zod';

const patchSchema = z.object({
  decision: z.enum(['approve', 'reject', 'suspend', 'revoke', 'verify_whatsapp']),
  groupId: z.string().optional(),
});

const editSchema = z.object({
  displayName: z.string().trim().min(3, 'Nama lengkap minimal 3 karakter.').max(100),
  whatsapp: z
    .string()
    .trim()
    .min(9, 'Nomor WhatsApp minimal 9 digit (contoh: 081234567890 atau +6281234567890).')
    .max(16, 'Nomor WhatsApp maksimal 16 digit.')
    .refine(isValidIndonesianPhone, 'Nomor WhatsApp harus diawali 08 atau +628 yang valid.'),
  email: z
    .string()
    .trim()
    .email('Format email tidak valid.')
    .optional()
    .or(z.literal('')),
  partnerGroupId: z.string().trim().min(1, 'Kelompok ternak wajib dipilih.'),
  accountStatus: z.enum(['active', 'suspended', 'revoked']).default('active'),
  newPassword: z
    .string()
    .min(8, 'Kata sandi baru minimal 8 karakter.')
    .max(128)
    .optional()
    .or(z.literal('')),
});

/**
 * PATCH /api/admin/sellers/[id]
 * Quick status actions (suspend, activate/approve, revoke).
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requireRole(['admin', 'super_admin']);
  if (!actor) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  try {
    const { id } = await params;
    const d = patchSchema.parse(await req.json());
    const db = getDb();
    const user = (await db.prepare(`SELECT id, role, whatsapp_number, whatsapp_verified FROM users WHERE id=?`).get(id)) as any;
    if (!user) return NextResponse.json({ error: 'Akun tidak ditemukan.' }, { status: 404 });
    if (!['seller', 'pending_seller'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Hanya akun penjual yang dapat dikelola melalui menu ini.' },
        { status: 403 }
      );
    }

    if (d.decision === 'verify_whatsapp') {
      await db.prepare(`UPDATE users SET whatsapp_verified=1, updated_at=CURRENT_TIMESTAMP WHERE id=? AND whatsapp_number IS NOT NULL`).run(id);
      await audit(actor.id, 'seller.whatsapp_manually_verified', 'user', id, {});
      return NextResponse.json({ ok: true, whatsappVerified: true });
    }

    const accountStatus =
      d.decision === 'approve'
        ? 'active'
        : d.decision === 'reject'
        ? 'rejected'
        : d.decision === 'suspend'
        ? 'suspended'
        : 'revoked';
    const role = d.decision === 'approve' ? 'seller' : user.role;
    const verifiedFlag = d.decision === 'approve' ? 1 : user.whatsapp_verified;

    await db
      .prepare(
        `UPDATE users
         SET account_status=?, role=?, whatsapp_verified=?, partner_group_id=COALESCE(?, partner_group_id), updated_at=CURRENT_TIMESTAMP
         WHERE id=?`
      )
      .run(accountStatus, role, verifiedFlag, d.groupId || null, id);

    await audit(actor.id, `seller.${d.decision}`, 'user', id, { groupId: d.groupId || null });
    return NextResponse.json({ ok: true, status: accountStatus });
  } catch (e: any) {
    return NextResponse.json({ error: e?.issues?.[0]?.message || 'Gagal memperbarui akun.' }, { status: 400 });
  }
}

/**
 * PUT /api/admin/sellers/[id]
 * Allows Admin / Super Admin to edit a seller account's profile info,
 * including display name, WhatsApp, optional email, partner group, and status.
 * Automatically cascades name/WhatsApp/group changes to linked listing contacts.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requireRole(['admin', 'super_admin']);
  if (!actor) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  try {
    const { id } = await params;
    const d = editSchema.parse(await req.json());
    const db = getDb();

    const target = (await db.prepare(`SELECT id, role FROM users WHERE id=?`).get(id)) as { id: string; role: string } | undefined;
    if (!target) return NextResponse.json({ error: 'Akun penjual tidak ditemukan.' }, { status: 404 });
    if (['admin', 'super_admin'].includes(target.role) && actor.role !== 'super_admin') {
      return NextResponse.json({ error: 'Tidak dapat mengubah akun administrator.' }, { status: 403 });
    }

    const grp = await db.prepare(`SELECT id FROM partner_groups WHERE id=?`).get(d.partnerGroupId);
    if (!grp) return NextResponse.json({ error: 'Kelompok ternak tidak ditemukan.' }, { status: 400 });

    const normalizedWa = normalizeIndonesianPhone(d.whatsapp);
    const cleanedEmail = d.email ? d.email.toLowerCase() : '';

    const dupWa = await db.prepare(`SELECT id FROM users WHERE whatsapp_number=? AND id!=?`).get(normalizedWa, id);
    if (dupWa) return NextResponse.json({ error: 'Nomor WhatsApp sudah digunakan akun lain.' }, { status: 400 });

    if (cleanedEmail) {
      const dupEmail = await db.prepare(`SELECT id FROM users WHERE lower(email)=lower(?) AND id!=?`).get(cleanedEmail, id);
      if (dupEmail) return NextResponse.json({ error: 'Email sudah digunakan akun lain.' }, { status: 400 });
    }

    const storedEmail: string | null = cleanedEmail || null;

    const hasPasswordReset = Boolean(d.newPassword && d.newPassword.length >= 8);
    const nextPasswordHash = hasPasswordReset ? bcrypt.hashSync(d.newPassword!, 10) : null;

    const syncedCount = await db.transaction(async (tx) => {
      if (nextPasswordHash) {
        await tx
          .prepare(
            `UPDATE users
             SET display_name=?, whatsapp_number=?, email=?, partner_group_id=?, account_status=?, password_hash=?, token_version=COALESCE(token_version, 1)+1, updated_at=CURRENT_TIMESTAMP
             WHERE id=?`
          )
          .run(d.displayName, normalizedWa, storedEmail, d.partnerGroupId, d.accountStatus, nextPasswordHash, id);
      } else {
        await tx
          .prepare(
            `UPDATE users
             SET display_name=?, whatsapp_number=?, email=?, partner_group_id=?, account_status=?, updated_at=CURRENT_TIMESTAMP
             WHERE id=?`
          )
          .run(d.displayName, normalizedWa, storedEmail, d.partnerGroupId, d.accountStatus, id);
      }

      const synced = await tx
        .prepare(
          `UPDATE owner_profiles
           SET display_name=?, whatsapp_number=?, partner_group_id=?, updated_at=CURRENT_TIMESTAMP
           WHERE contact_seller_id=? OR (contact_seller_id IS NULL AND created_by=?)`
        )
        .run(d.displayName, normalizedWa, d.partnerGroupId, id, id);

      return synced.changes;
    });

    await audit(actor.id, 'seller.updated_by_admin', 'user', id, {
      partnerGroupId: d.partnerGroupId,
      accountStatus: d.accountStatus,
      syncedListingsCount: syncedCount,
      passwordReset: hasPasswordReset,
    });

    return NextResponse.json({
      ok: true,
      id,
      syncedListingsCount: syncedCount,
      passwordReset: hasPasswordReset,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.issues?.[0]?.message || 'Gagal menyimpan perubahan akun.' }, { status: 400 });
  }
}

/**
 * DELETE /api/admin/sellers/[id]
 * Allows Admin / Super Admin to permanently delete a seller account.
 * Admin and Super Admin accounts cannot be deleted via this endpoint.
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await requireRole(['admin', 'super_admin']);
  if (!actor) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  try {
    const { id } = await params;
    const db = getDb();

    const target = (await db
      .prepare(`SELECT id, role, display_name FROM users WHERE id = ?`)
      .get(id)) as { id: string; role: string; display_name: string } | undefined;

    if (!target) {
      return NextResponse.json({ error: 'Akun penjual tidak ditemukan.' }, { status: 404 });
    }
    if (!['seller', 'pending_seller'].includes(target.role)) {
      return NextResponse.json(
        { error: 'Hanya akun penjual yang dapat dihapus melalui menu ini.' },
        { status: 403 }
      );
    }

    await db.transaction(async (tx) => {
      await tx.prepare(`UPDATE owner_profiles SET contact_seller_id = NULL WHERE contact_seller_id = ?`).run(id);
      await tx.prepare(`UPDATE owner_profiles SET created_by = ? WHERE created_by = ?`).run(actor.id, id);
      await tx.prepare(`UPDATE products SET created_by = ? WHERE created_by = ?`).run(actor.id, id);
      await tx.prepare(`UPDATE product_revisions SET submitted_by = ? WHERE submitted_by = ?`).run(actor.id, id);
      await tx.prepare(`UPDATE audit_logs SET actor_id = NULL WHERE actor_id = ?`).run(id);
      await tx.prepare(`DELETE FROM users WHERE id = ?`).run(id);
    });

    await audit(actor.id, 'seller.deleted_by_admin', 'user', id, {
      displayName: target.display_name,
      previousRole: target.role,
    });

    return NextResponse.json({
      ok: true,
      id,
      message: `Akun penjual "${target.display_name}" berhasil dihapus.`,
    });
  } catch (e: any) {
    console.error('[DELETE /api/admin/sellers/[id]] Failed to delete seller:', e);
    return NextResponse.json({ error: 'Gagal menghapus akun penjual.' }, { status: 500 });
  }
}
