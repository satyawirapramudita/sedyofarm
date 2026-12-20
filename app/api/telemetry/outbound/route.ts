import { NextRequest,NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
const schema=z.object({productId:z.string().optional(),channel:z.enum(['shopee','tokopedia','owner_whatsapp','professor_whatsapp','group_whatsapp']),groupId:z.string().optional(),locale:z.enum(['id','en']).default('id')});
export async function POST(req:NextRequest){try{const d=schema.parse(await req.json());await getDb().prepare(`INSERT INTO outbound_click_events (id,product_id,channel,partner_group_id,locale) VALUES (?,?,?,?,?)`).run(randomUUID(),d.productId||null,d.channel,d.groupId||null,d.locale);return NextResponse.json({ok:true});}catch{return NextResponse.json({error:'Invalid event.'},{status:400});}}
