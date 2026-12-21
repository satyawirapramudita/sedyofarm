import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { getDb, audit } from '@/lib/db';
import { normalizeIndonesianPhone, isValidIndonesianPhone } from '@/lib/utils';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const schema = z.object({
  displayName: z.string().trim().min(3, 'Nama lengkap minimal 3 karakter.').max(100),
  email: z
    .string()
    .trim()
    .email('Format email tidak valid.')
    .optional()
    .or(z.literal('')),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.').max(128, 'Kata sandi maksimal 128 karakter.'),
  whatsapp: z
    .string()
    .trim()
    .min(9, 'Nomor WhatsApp minimal 9 digit (contoh: 081234567890 atau +6281234567890).')
    .max(16, 'Nomor WhatsApp maksimal 16 digit.')
    .refine(isValidIndonesianPhone, 'Nomor WhatsApp harus diawali 08 atau +628 yang valid.'),
  groupSlug: z.enum(['sedyo-makmur', 'sedyo-manunggal']),
});

/**
 * POST /api/auth/register
 * Registers a new seller account in `pending` state awaiting Admin / Super Admin approval.
 * Email is optional for sellers; Indonesian WhatsApp number is the primary required identifier.
 */
export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`register:${ip}`, 8, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Terlalu banyak percobaan pendaftaran. Coba lagi beberapa menit lagi.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }
    const input = schema.parse(await req.json());
    const db = getDb();
    const normalizedWa = normalizeIndonesianPhone(input.whatsapp);
    const cleanedEmail = input.email ? input.email.trim().toLowerCase() : '';

    const group = (await db.prepare(`SELECT id FROM partner_groups WHERE slug=?`).get(input.groupSlug)) as
      | { id: string }
      | undefined;
    if (!group) return NextResponse.json({ error: 'Kelompok tidak ditemukan.' }, { status: 400 });

    const existingWa = await db.prepare(`SELECT id FROM users WHERE whatsapp_number=?`).get(normalizedWa);
    const existingEmail = cleanedEmail
      ? await db.prepare(`SELECT id FROM users WHERE lower(email)=lower(?)`).get(cleanedEmail)
      : undefined;
    if (existingWa || existingEmail) {
      return NextResponse.json(
        { error: 'Data pendaftaran tidak dapat diproses. Periksa kembali nomor WhatsApp atau email Anda.' },
        { status: 400 }
      );
    }

    const storedEmail: string | null = cleanedEmail || null;

    const id = randomUUID();
    const passwordHash = await bcrypt.hash(input.password, 10);
    await db
      .prepare(
        `INSERT INTO users (
          id, email, password_hash, display_name, role, account_status,
          partner_group_id, whatsapp_number, whatsapp_verified
        ) VALUES (?, ?, ?, ?, 'pending_seller', 'pending', ?, ?, 0)`
      )
      .run(id, storedEmail, passwordHash, input.displayName, group.id, normalizedWa);

    await audit(id, 'seller.registered_pending', 'user', id, {
      groupSlug: input.groupSlug,
      hasEmail: Boolean(cleanedEmail),
    });

    return NextResponse.json(
      {
        ok: true,
        status: 'pending',
        message: 'Pendaftaran berhasil! Akun Anda menunggu persetujuan Admin sebelum aktif.',
      },
      { status: 201 }
    );
  } catch (e: any) {
    const msg =
      e?.code === '23505'
        ? 'Nomor WhatsApp atau email sudah terdaftar.'
        : e?.issues?.[0]?.message || 'Pendaftaran gagal.';
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
