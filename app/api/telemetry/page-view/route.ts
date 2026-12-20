import { NextRequest,NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { randomUUID,createHash } from 'node:crypto';
import { z } from 'zod';
const schema=z.object({path:z.string().max(300),locale:z.enum(['id','en']).default('id'),visitor:z.string().max(100).optional()});
export async function POST(req:NextRequest){try{const d=schema.parse(await req.json());const hash=d.visitor?createHash('sha256').update(d.visitor).digest('hex').slice(0,20):null;await getDb().prepare(`INSERT INTO page_view_events (id,page_path,locale,visitor_hash) VALUES (?,?,?,?)`).run(randomUUID(),d.path,d.locale,hash);return NextResponse.json({ok:true});}catch{return NextResponse.json({error:'Invalid page event.'},{status:400});}}
