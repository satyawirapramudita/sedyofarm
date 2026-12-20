import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireRole } from '@/lib/auth';
import { audit, getDb } from '@/lib/db';
import { isValidIndonesianPhone, normalizeIndonesianPhone } from '@/lib/utils';

const createAdminSchema = z.object({
  displayName: z.string().trim().min(3, 'Nama lengkap minimal 3 karakter.').max(100),
  email: z.string().trim().email('Format email admin tidak valid.').max(120),
  whatsapp: z
    .string()
    .trim()
    .min(9, 'Nomor WhatsApp minimal 9 digit (contoh: 081234567890 atau +6281234567890).')
    .max(16, 'Nomor WhatsApp maksimal 16 digit.')
    .refine(isValidIndonesianPhone, 'Nomor WhatsApp harus diawali 08 atau +628 yang valid.'),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.').max(128),
  accountStatus: z.enum(['active', 'suspended']).default('active'),
});

/**
 * GET /api/admin/admins
 * Super Admin only: lists all Admin & Super Admin accounts (never returns password_hash).
 */
export async function GET() {
  const actor = await requireRole(['super_admin']);
  if (!actor) {
    return NextResponse.json(
      { error: 'Akses ditolak. Hanya Super Admin yang dapat mengelola akun admin.' },
      { status: 403 }
    );
  }

  const rows = await getDb()
    .prepare(
      `SELECT id, email, display_name, role, account_status, whatsapp_number, created_at
       FROM users
       WHERE role IN ('admin', 'super_admin')
       ORDER BY CASE role WHEN 'super_admin' THEN 0 ELSE 1 END, created_at DESC`
    )
    .all();

  return NextResponse.json({ admins: rows });
}

/**
 * POST /api/admin/admins
 * Super Admin only: creates a new Admin account (`role = 'admin'` enforced server-side).
 */
export async function POST(req: NextRequest) {
  const actor = await requireRole(['super_admin']);
  if (!actor) {
    return NextResponse.json(
      { error: 'Akses ditolak. Hanya Super Admin yang dapat membuat akun admin baru.' },
      { status: 403 }
    );
  }

  try {
    const d = createAdminSchema.parse(await req.json());
    const db = getDb();

    const cleanedEmail = d.email.toLowerCase();
    const normalizedWa = normalizeIndonesianPhone(d.whatsapp);

    const dupEmail = await db
      .prepare(`SELECT id FROM users WHERE lower(email) = lower(?)`)
      .get(cleanedEmail);
    if (dupEmail) {
      return NextResponse.json({ error: 'Email sudah terdaftar pada akun lain.' }, { status: 400 });
    }

    const dupWa = await db
      .prepare(`SELECT id FROM users WHERE whatsapp_number = ?`)
      .get(normalizedWa);
    if (dupWa) {
      return NextResponse.json(
        { error: 'Nomor WhatsApp sudah terdaftar pada akun lain.' },
        { status: 400 }
      );
    }

    const id = randomUUID();
    const passwordHash = bcrypt.hashSync(d.password, 10);

    // Role is strictly hardcoded to 'admin' to prevent privilege escalation
    await db
      .prepare(
        `INSERT INTO users (
           id, email, password_hash, display_name, role, account_status,
           partner_group_id, whatsapp_number, whatsapp_verified
         ) VALUES (?, ?, ?, ?, 'admin', ?, NULL, ?, 1)`
      )
      .run(id, cleanedEmail, passwordHash, d.displayName, d.accountStatus, normalizedWa);

    await audit(actor.id, 'admin.created_by_super_admin', 'user', id, {
      email: cleanedEmail,
      accountStatus: d.accountStatus,
    });

    return NextResponse.json(
      {
        ok: true,
        admin: {
          id,
          email: cleanedEmail,
          display_name: d.displayName,
          role: 'admin',
          account_status: d.accountStatus,
          whatsapp_number: normalizedWa,
        },
        message: `Akun Admin "${d.displayName}" berhasil dibuat.`,
      },
      { status: 201 }
    );
  } catch (e: any) {
    const msg =
      e?.code === '23505'
        ? 'Email atau nomor WhatsApp sudah terdaftar.'
        : e?.issues?.[0]?.message || 'Gagal membuat akun admin baru.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
