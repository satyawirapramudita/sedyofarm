import { NextRequest, NextResponse } from 'next/server';
import { getOnboardingSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { normalizeIndonesianPhone, isValidIndonesianPhone } from '@/lib/utils';
import { z } from 'zod';
const schema = z.object({ whatsapp: z.string().min(9).max(16).refine(isValidIndonesianPhone, 'Nomor WhatsApp Indonesia tidak valid.'), groupSlug: z.enum(['sedyo-makmur','sedyo-manunggal']) });
export async function POST(req: NextRequest) {
  const user = await getOnboardingSession();
  if (!user || user.role !== 'pending_seller') return NextResponse.json({ error: 'Sesi onboarding tidak ditemukan.' }, { status: 401 });
  try {
    const data = schema.parse(await req.json());
    const db = getDb();
    const group = (await db.prepare('SELECT id FROM partner_groups WHERE slug=?').get(data.groupSlug)) as any;
    if (!group) return NextResponse.json({ error: 'Kelompok tidak ditemukan.' }, { status: 400 });
    const normalizedWa = normalizeIndonesianPhone(data.whatsapp);
    const dupWa = await db.prepare('SELECT id FROM users WHERE whatsapp_number=? AND id!=?').get(normalizedWa, user.id);
    if (dupWa) return NextResponse.json({ error: 'Nomor WhatsApp sudah terdaftar pada akun lain.' }, { status: 400 });
    await db.prepare(`UPDATE users SET whatsapp_number=?,partner_group_id=?,whatsapp_verified=0,updated_at=CURRENT_TIMESTAMP WHERE id=? AND account_status='pending'`).run(normalizedWa, group.id, user.id);
    return NextResponse.json({ ok: true, status: 'pending', message: 'Data tersimpan. Admin akan memverifikasi nomor WhatsApp dan keanggotaan kelompok.' });
  } catch (error: any) { return NextResponse.json({ error: error?.issues?.[0]?.message || 'Gagal menyimpan data.' }, { status: 400 }); }
}
