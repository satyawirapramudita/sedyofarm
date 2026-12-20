import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth';
import { audit, getDb } from '@/lib/db';

const statusSchema = z.object({
  accountStatus: z.enum(['active', 'suspended']),
});

/**
 * PATCH /api/admin/admins/[id]
 * Super Admin only: suspends or reactivates an Admin account.
 * Super Admin accounts and self cannot be suspended via this endpoint.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await requireRole(['super_admin']);
  if (!actor) {
    return NextResponse.json(
      { error: 'Akses ditolak. Hanya Super Admin yang dapat mengelola akun admin.' },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    const { accountStatus } = statusSchema.parse(await req.json());
    const db = getDb();

    const target = (await db
      .prepare(`SELECT id, role, display_name FROM users WHERE id = ?`)
      .get(id)) as { id: string; role: string; display_name: string } | undefined;

    if (!target || !['admin', 'super_admin'].includes(target.role)) {
      return NextResponse.json({ error: 'Akun admin tidak ditemukan.' }, { status: 404 });
    }
    if (target.role === 'super_admin' || target.id === actor.id) {
      return NextResponse.json(
        { error: 'Status akun Super Admin tidak dapat diubah dari menu ini.' },
        { status: 400 }
      );
    }

    await db.prepare(`UPDATE users SET account_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
      accountStatus,
      id
    );

    await audit(actor.id, 'admin.status_updated', 'user', id, {
      displayName: target.display_name,
      accountStatus,
    });

    return NextResponse.json({ ok: true, id, account_status: accountStatus });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.issues?.[0]?.message || 'Gagal memperbarui status akun admin.' },
      { status: 400 }
    );
  }
}
