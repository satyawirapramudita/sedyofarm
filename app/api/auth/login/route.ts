import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { createSession } from '@/lib/auth';
import { normalizeIndonesianPhone, isValidIndonesianPhone } from '@/lib/utils';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const schema = z.object({
  identifier: z.string().trim().min(3).max(160),
  password: z.string().min(8).max(128),
});

/**
 * POST /api/auth/login
 * Authenticates users by either Indonesian WhatsApp number or email (email is optional for sellers).
 */
export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`login:${ip}`, 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      );
    }
    const input = schema.parse(await req.json());
    const db = getDb();
    const looksLikePhone =
      /^[+0-9][0-9+ ()-]{7,18}$/.test(input.identifier) && isValidIndonesianPhone(input.identifier);
    const normalizedPhone = looksLikePhone ? normalizeIndonesianPhone(input.identifier) : '';
    const user = (
      looksLikePhone
        ? await db.prepare(`SELECT * FROM users WHERE whatsapp_number=?`).get(normalizedPhone)
        : await db.prepare(`SELECT * FROM users WHERE lower(email)=lower(?)`).get(input.identifier)
    ) as any;

    if (!user || !(await bcrypt.compare(input.password, user.password_hash))) {
      return NextResponse.json({ error: 'Nomor WhatsApp / email atau kata sandi tidak sesuai.' }, { status: 401 });
    }
    if (user.account_status === 'pending') {
      return NextResponse.json(
        { error: 'Akun Anda masih menunggu persetujuan Admin / Super Admin sebelum dapat digunakan.' },
        { status: 403 }
      );
    }
    if (user.account_status === 'rejected') {
      return NextResponse.json(
        { error: 'Pendaftaran akun Anda ditolak oleh Admin. Hubungi tim program untuk informasi lebih lanjut.' },
        { status: 403 }
      );
    }
    if (user.account_status !== 'active') {
      return NextResponse.json({ error: 'Akun tidak aktif atau sedang disuspend. Hubungi administrator.' }, { status: 403 });
    }

    const sessionEmail = user.email || user.whatsapp_number || '';
    await createSession({
      id: user.id,
      email: sessionEmail,
      displayName: user.display_name,
      role: user.role,
      accountStatus: user.account_status,
      partnerGroupId: user.partner_group_id,
    });

    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        whatsapp: user.whatsapp_number,
        displayName: user.display_name,
        role: user.role,
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.issues?.[0]?.message || 'Permintaan tidak valid.' }, { status: 400 });
  }
}
