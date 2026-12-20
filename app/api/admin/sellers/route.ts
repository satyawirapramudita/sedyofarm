import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { requireRole } from '@/lib/auth';
import { getDb, audit } from '@/lib/db';
import { isValidIndonesianPhone, normalizeIndonesianPhone } from '@/lib/utils';

const createSellerSchema = z.object({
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
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.').max(128),
  partnerGroupId: z.string().trim().min(1, 'Kelompok ternak wajib dipilih.'),
  accountStatus: z.enum(['active', 'suspended']).default('active'),
});

/**
 * GET /api/admin/sellers
 * Lists all seller accounts along with partner group info for Admin / Super Admin.
 */
export async function GET() {
  const user = await requireRole(['admin', 'super_admin']);
  if (!user) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  const rows = await getDb()
    .prepare(
      `SELECT u.id, u.email, u.display_name, u.role, u.account_status,
              u.whatsapp_number, u.whatsapp_verified, u.partner_group_id,
              u.created_at, g.name_id AS group_name
       FROM users u
       LEFT JOIN partner_groups g ON g.id = u.partner_group_id
       WHERE u.role IN ('pending_seller', 'seller')
       ORDER BY CASE u.account_status WHEN 'pending' THEN 0 ELSE 1 END, u.created_at DESC`
    )
    .all();

  return NextResponse.json({ sellers: rows });
}

/**
 * POST /api/admin/sellers
 * Allows Admin / Super Admin to create a new seller account directly.
 * Email is optional; Indonesian WhatsApp number and initial password (>= 8 chars) are required.
 */
export async function POST(req: NextRequest) {
  const actor = await requireRole(['admin', 'super_admin']);
  if (!actor) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  try {
    const d = createSellerSchema.parse(await req.json());
    const db = getDb();

    const grp = await db.prepare(`SELECT id FROM partner_groups WHERE id=?`).get(d.partnerGroupId);
    if (!grp) {
      return NextResponse.json({ error: 'Kelompok ternak tidak ditemukan.' }, { status: 400 });
    }

    const normalizedWa = normalizeIndonesianPhone(d.whatsapp);
    const cleanedEmail = d.email ? d.email.toLowerCase() : '';

    const dupWa = await db.prepare(`SELECT id FROM users WHERE whatsapp_number=?`).get(normalizedWa);
    if (dupWa) {
      return NextResponse.json({ error: 'Nomor WhatsApp sudah terdaftar pada akun lain.' }, { status: 400 });
    }

    if (cleanedEmail) {
      const dupEmail = await db.prepare(`SELECT id FROM users WHERE lower(email)=lower(?)`).get(cleanedEmail);
      if (dupEmail) {
        return NextResponse.json({ error: 'Email sudah terdaftar pada akun lain.' }, { status: 400 });
      }
    }

    const storedEmail: string | null = cleanedEmail || null;

    const id = randomUUID();
    const passwordHash = bcrypt.hashSync(d.password, 10);

    await db
      .prepare(
        `INSERT INTO users (
           id, email, password_hash, display_name, role, account_status,
           partner_group_id, whatsapp_number, whatsapp_verified
         ) VALUES (?, ?, ?, ?, 'seller', ?, ?, ?, 1)`
      )
      .run(id, storedEmail, passwordHash, d.displayName, d.accountStatus, d.partnerGroupId, normalizedWa);

    await audit(actor.id, 'seller.created_by_admin', 'user', id, {
      partnerGroupId: d.partnerGroupId,
      accountStatus: d.accountStatus,
      hasEmail: Boolean(cleanedEmail),
    });

    return NextResponse.json(
      { ok: true, id, message: `Akun penjual "${d.displayName}" berhasil ditambahkan.` },
      { status: 201 }
    );
  } catch (e: any) {
    const msg =
      e?.code === '23505'
        ? 'Nomor WhatsApp atau email sudah terdaftar.'
        : e?.issues?.[0]?.message || 'Gagal menambahkan akun penjual.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
