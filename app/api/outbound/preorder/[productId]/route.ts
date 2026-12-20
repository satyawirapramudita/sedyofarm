import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { randomUUID } from 'node:crypto';
export async function GET(req:Request,{params}:{params:Promise<{productId:string}>}){
 const {productId}=await params;const db=getDb();
 const [product,enabled,contact]=await Promise.all([
  db.prepare(`SELECT p.title_id,p.partner_group_id,p.commercialization_status,p.availability_status,p.moderation_status,p.public_visibility,p.is_demo FROM products p WHERE p.id=?`).get(productId) as Promise<any>,
  db.prepare(`SELECT setting_value FROM system_settings WHERE setting_key='commercial_estrus_device'`).get() as Promise<any>,
  db.prepare(`SELECT setting_value FROM system_settings WHERE setting_key='professor_preorder_whatsapp'`).get() as Promise<any>
 ]);
 if(!product||product.commercialization_status!=='approved'||product.availability_status!=='preorder_open'||product.moderation_status!=='published'||!product.public_visibility||product.is_demo||enabled?.setting_value!=='true'||!contact?.setting_value)return NextResponse.redirect(new URL('/id/research?notice=preorder-not-available',req.url));
 await db.prepare(`INSERT INTO outbound_click_events (id,product_id,channel,partner_group_id,locale) VALUES (?,?,?,?,?)`).run(randomUUID(),productId,'professor_whatsapp',product.partner_group_id,'id');
 const msg=encodeURIComponent(`Halo, saya ingin menanyakan informasi pre-order ${product.title_id}.`);return NextResponse.redirect(`https://wa.me/${contact.setting_value.replace(/\D/g,'')}?text=${msg}`);
}
