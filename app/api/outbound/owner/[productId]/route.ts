import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { randomUUID } from 'node:crypto';
export async function GET(req:Request,{params}:{params:Promise<{productId:string}>}){
 const {productId}=await params;const db=getDb();
 const row=(await db.prepare(`SELECT o.whatsapp_number,o.consent_status,o.verification_status,p.title_id,p.slug,p.partner_group_id FROM products p JOIN owner_profiles o ON o.id=p.owner_profile_id WHERE p.id=? AND p.moderation_status='published' AND p.public_visibility=1 AND p.availability_status='available'`).get(productId)) as any;
 if(!row||row.consent_status!=='granted'||row.verification_status!=='verified'||!row.whatsapp_number)return NextResponse.redirect(new URL('/id/contact?notice=contact-unavailable',req.url));
 await db.prepare(`INSERT INTO outbound_click_events (id,product_id,channel,partner_group_id,locale) VALUES (?,?,?,?,?)`).run(randomUUID(),productId,'owner_whatsapp',row.partner_group_id,'id');
 const text=encodeURIComponent(`Halo, saya tertarik dengan ${row.title_id} (${new URL(req.url).origin}/id/products/${row.slug}). Mohon informasi lebih lanjut mengenai kondisi dan ketersediaannya.`);
 return NextResponse.redirect(`https://wa.me/${row.whatsapp_number.replace(/\D/g,'')}?text=${text}`);
}
