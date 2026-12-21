import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { createSession, getSession } from '@/lib/auth';
import { audit, getDb } from '@/lib/db';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Kata sandi saat ini wajib diisi.').max(128),
    newPassword: z.string().min(8, 'Kata sandi baru minimal 8 karakter.').max(128),
    confirmPassword: z.string().min(8, 'Konfirmasi kata sandi minimal 8 karakter.').max(128),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Konfirmasi kata sandi baru tidak cocok.',
    path: ['confirmPassword'],
  });

/**
 * POST /api/auth/change-password
 * Allows any authenticated active user (Seller, Admin, or Super Admin)
 * to change their own password after verifying their current password.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || !['seller', 'admin', 'super_admin'].includes(session.role)) {
    return NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
  }

  try {
    const d = changePasswordSchema.parse(await req.json());
    const db = getDb();

    const row = (await db
      .prepare(`SELECT id, password_hash FROM users WHERE id = ? AND account_status = 'active'`)
      .get(session.id)) as { id: string; password_hash: string } | undefined;

    if (!row || !row.password_hash) {
      return NextResponse.json({ error: 'Akun tidak ditemukan atau tidak aktif.' }, { status: 404 });
    }

    if (!(await bcrypt.compare(d.currentPassword, row.password_hash))) {
      return NextResponse.json({ error: 'Kata sandi saat ini tidak sesuai.' }, { status: 400 });
    }

    if (d.currentPassword === d.newPassword) {
      return NextResponse.json(
        { error: 'Kata sandi baru harus berbeda dengan kata sandi saat ini.' },
        { status: 400 }
      );
    }

    const nextHash = await bcrypt.hash(d.newPassword, 10);
    await db
      .prepare(
        `UPDATE users
         SET password_hash = ?,
             token_version = COALESCE(token_version, 1) + 1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(nextHash, session.id);

    // Re-issue caller's session with incremented token_version so all previously stolen JWTs are invalidated
    await createSession(session);
    await audit(session.id, 'auth.password_changed', 'user', session.id, { role: session.role });

    return NextResponse.json({
      ok: true,
      message: 'Kata sandi berhasil diperbarui.',
    });
  } catch (e: any) {
    const msg = e?.issues?.[0]?.message || 'Gagal mengubah kata sandi.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
