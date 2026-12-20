import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { randomUUID } from 'node:crypto';
import { isValidIndonesianPhone, normalizeIndonesianPhone } from '@/lib/utils';

export async function GET(req: Request) {
  const db = getDb();
  const row = (await db.prepare(`SELECT setting_value FROM system_settings WHERE setting_key='public_contact_whatsapp'`).get()) as { setting_value: string } | undefined;
  const number = row?.setting_value || '';
  const url = new URL(req.url);
  const locale = url.searchParams.get('locale') === 'en' ? 'en' : 'id';
  if (!number || !isValidIndonesianPhone(number)) {
    return NextResponse.redirect(new URL(`/${locale}/contact?notice=contact-unavailable`, req.url));
  }
  await db.prepare(`INSERT INTO outbound_click_events (id,channel,locale) VALUES (?,?,?)`).run(randomUUID(), 'group_whatsapp', locale);
  const message = locale === 'en'
    ? 'Hello, I would like to ask for information about sedyofarm.'
    : 'Halo, saya ingin bertanya mengenai sedyofarm dan produk kelompok ternak.';
  const phone = normalizeIndonesianPhone(number).replace(/\D/g, '');
  return NextResponse.redirect(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
}
