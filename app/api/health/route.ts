import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
export const dynamic='force-dynamic';
export async function GET(){try{const row=(await getDb().prepare(`SELECT 1 AS ok`).get()) as any;return NextResponse.json({status:'healthy',database:Number(row?.ok)===1?'connected':'unknown',checkedAt:new Date().toISOString(),mode:process.env.VERCEL?'vercel':'local'});}catch{return NextResponse.json({status:'degraded',database:'unavailable',checkedAt:new Date().toISOString()},{status:503});}}
