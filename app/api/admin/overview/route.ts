import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb } from '@/lib/db';
export async function GET(){
 const user=await requireRole(['admin','super_admin']); if(!user)return NextResponse.json({error:'Akses ditolak.'},{status:403});
 const db=getDb();
 const count=async (sql:string)=>Number(((await db.prepare(sql).get()) as any)?.n||0);
 const [sellersPending,reviewsPending,productsPublished,outboundClicks,pageViews,recentAudit]=await Promise.all([
  count(`SELECT COUNT(*) AS n FROM users WHERE role='pending_seller' AND account_status='pending'`),
  count(`SELECT COUNT(*) AS n FROM product_revisions WHERE status='pending_review'`),
  count(`SELECT COUNT(*) AS n FROM products WHERE moderation_status='published' AND public_visibility=1`),
  count(`SELECT COUNT(*) AS n FROM outbound_click_events`),
  count(`SELECT COUNT(*) AS n FROM page_view_events`),
  db.prepare(`SELECT a.*,u.display_name FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 8`).all()
 ]);
 return NextResponse.json({sellersPending,reviewsPending,productsPublished,outboundClicks,pageViews,recentAudit});
}
