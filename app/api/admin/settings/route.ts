import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, audit } from '@/lib/db';
import { isValidIndonesianPhone, normalizeIndonesianPhone, validateExternalUrl } from '@/lib/utils';
import { z } from 'zod';
const schema = z.object({
  publicContactWhatsapp: z.string().optional(), professorWhatsapp: z.string().optional(),
  commercialTali: z.boolean(), commercialEstrus: z.boolean(), approvalReference: z.string().max(500).optional(),
  taliShopeeUrl: z.string().optional(), taliTokopediaUrl: z.string().optional(), estrusLeadTimeDays: z.number().int().min(1).max(180).nullable().optional(),
});
export async function GET() {
  const u = await requireRole(['admin','super_admin']);
  if (!u) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  const db = getDb();
  const [rows, links] = await Promise.all([
    db.prepare('SELECT setting_key,setting_value FROM system_settings').all() as Promise<any[]>,
    db.prepare(`SELECT channel,destination_url FROM marketplace_links WHERE product_id='prod-tali-showcase' AND is_active=1`).all() as Promise<any[]>,
  ]);
  const map: Record<string,string> = {}; rows.forEach(r => map[r.setting_key] = r.setting_value);
  return NextResponse.json({
    publicContactWhatsapp: map.public_contact_whatsapp || '', professorWhatsapp: map.professor_preorder_whatsapp || '',
    commercialTali: map.commercial_tali_medis === 'true', commercialEstrus: map.commercial_estrus_device === 'true',
    approvalReference: map.commercial_approval_reference || '',
    taliShopeeUrl: links.find(x=>x.channel==='shopee')?.destination_url || '',
    taliTokopediaUrl: links.find(x=>x.channel==='tokopedia')?.destination_url || '',
    estrusLeadTimeDays: Number(map.estrus_lead_time_days || 0) || null,
  });
}
export async function PATCH(req: NextRequest) {
  const u = await requireRole(['super_admin']);
  if (!u) return NextResponse.json({ error: 'Hanya super-admin yang dapat mengubah kontak sensitif dan status komersialisasi.' }, { status: 403 });
  try {
    const d = schema.parse(await req.json());
    const publicWa = d.publicContactWhatsapp ? normalizeIndonesianPhone(d.publicContactWhatsapp) : '';
    const professorWa = d.professorWhatsapp ? normalizeIndonesianPhone(d.professorWhatsapp) : '';
    if (publicWa && !isValidIndonesianPhone(d.publicContactWhatsapp!)) return NextResponse.json({error:'Nomor WhatsApp kelompok tidak valid.'},{status:400});
    if (professorWa && !isValidIndonesianPhone(d.professorWhatsapp!)) return NextResponse.json({error:'Nomor WhatsApp penanggung jawab tidak valid.'},{status:400});
    if ((d.commercialTali || d.commercialEstrus) && (!d.approvalReference || d.approvalReference.trim().length < 10)) return NextResponse.json({ error: 'Cantumkan referensi persetujuan tertulis minimal 10 karakter.' }, { status: 400 });
    if (d.commercialTali && !d.taliShopeeUrl && !d.taliTokopediaUrl) return NextResponse.json({error:'Aktivasi Tali Medis membutuhkan minimal satu tautan marketplace resmi.'},{status:400});
    if (d.taliShopeeUrl && !validateExternalUrl(d.taliShopeeUrl,'shopee')) return NextResponse.json({error:'Tautan Shopee Tali Medis harus memakai HTTPS dan domain shopee.co.id atau shp.ee.'},{status:400});
    if (d.taliTokopediaUrl && !validateExternalUrl(d.taliTokopediaUrl,'tokopedia')) return NextResponse.json({error:'Tautan Tokopedia Tali Medis harus memakai HTTPS dan domain tokopedia.com.'},{status:400});
    if (d.commercialEstrus && !professorWa) return NextResponse.json({error:'Aktivasi pre-order membutuhkan nomor WhatsApp resmi penanggung jawab.'},{status:400});
    if (d.commercialEstrus && !d.estrusLeadTimeDays) return NextResponse.json({error:'Aktivasi pre-order membutuhkan estimasi waktu produksi dalam hari.'},{status:400});
    const db = getDb();
    const putSql = `INSERT INTO system_settings (setting_key,setting_value,is_sensitive,updated_by) VALUES (?,?,?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value,is_sensitive=excluded.is_sensitive,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`;
    await db.transaction(async (tx) => {
      const put = tx.prepare(putSql);
      await put.run('public_contact_whatsapp', publicWa, 1, u.id);
      await put.run('professor_preorder_whatsapp', professorWa, 1, u.id);
      await put.run('commercial_tali_medis', String(d.commercialTali), 0, u.id);
      await put.run('commercial_estrus_device', String(d.commercialEstrus), 0, u.id);
      await put.run('commercial_approval_reference', d.approvalReference || '', 0, u.id);
      await put.run('estrus_lead_time_days', String(d.estrusLeadTimeDays || ''), 0, u.id);
      await tx.prepare(`UPDATE products SET commercialization_status=?,availability_status=? WHERE id='prod-tali-showcase'`).run(d.commercialTali?'approved':'not_approved', d.commercialTali?'available':'out_of_stock');
      await tx.prepare(`UPDATE products SET commercialization_status=?,availability_status=?,lead_time_days=? WHERE id='prod-estrus-showcase'`).run(d.commercialEstrus?'approved':'not_approved', d.commercialEstrus?'preorder_open':'preorder_closed', d.estrusLeadTimeDays || null);
      await tx.prepare(`DELETE FROM marketplace_links WHERE product_id='prod-tali-showcase'`).run();
      if (d.taliShopeeUrl) await tx.prepare(`INSERT INTO marketplace_links (id,product_id,channel,destination_url,is_active) VALUES (?,?,?,?,1)`).run(crypto.randomUUID(),'prod-tali-showcase','shopee',d.taliShopeeUrl);
      if (d.taliTokopediaUrl) await tx.prepare(`INSERT INTO marketplace_links (id,product_id,channel,destination_url,is_active) VALUES (?,?,?,?,1)`).run(crypto.randomUUID(),'prod-tali-showcase','tokopedia',d.taliTokopediaUrl);
    });
    await audit(u.id,'settings.commercialization_updated','system_settings','commercialization',{commercialTali:d.commercialTali,commercialEstrus:d.commercialEstrus,approvalReference:d.approvalReference||'',taliHasShopee:!!d.taliShopeeUrl,taliHasTokopedia:!!d.taliTokopediaUrl});
    return NextResponse.json({ ok: true });
  } catch (e:any) { return NextResponse.json({ error: e?.issues?.[0]?.message || 'Pengaturan gagal disimpan.' }, { status: 400 }); }
}
