import { NextRequest,NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb,audit } from '@/lib/db';
import { isSellerLivestockCategory } from '@/lib/utils';
import { z } from 'zod';
const schema=z.object({decision:z.enum(['approve','needs_revision','reject']),note:z.string().max(1000).optional(),titleEn:z.string().optional(),descriptionEn:z.string().optional(),ownerContactVerified:z.boolean().optional()});
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 const actor=await requireRole(['admin','super_admin']);if(!actor)return NextResponse.json({error:'Akses ditolak.'},{status:403});
 try{const {id}=await params;const d=schema.parse(await req.json());const db=getDb();
  const rev=(await db.prepare(`SELECT r.*,p.id AS product_id,c.slug AS category_slug FROM product_revisions r JOIN products p ON p.id=r.product_id JOIN categories c ON c.id=p.category_id WHERE r.id=?`).get(id)) as any;
  if(!rev)return NextResponse.json({error:'Revisi tidak ditemukan.'},{status:404});
  if(!isSellerLivestockCategory(rev.category_slug)&&actor.role!=='super_admin'){return NextResponse.json({error:'Hanya Super Admin yang dapat meninjau produk non-sapi.'},{status:403});}
  const status=d.decision==='approve'?'approved':d.decision==='needs_revision'?'needs_revision':'rejected';
  await db.prepare(`UPDATE product_revisions SET status=?,admin_feedback=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=?`).run(status,d.note||null,actor.id,id);
  if(d.decision==='approve'){
   const c=JSON.parse(rev.content_snapshot_json);
   await db.prepare(`UPDATE products SET title_id=?,description_id=?,title_en=?,description_en=?,price_amount_idr=?,price_type=?,moderation_status='published',public_visibility=1,published_at=COALESCE(published_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP,cattle_code=?,breed=?,sex=?,age_months=?,body_weight_kg=?,health_summary_public=?,reproductive_summary_public=?,net_weight_kg=?,ingredients_public=?,nutrition_highlights_public=?,target_livestock=?,feeding_instructions_public=?,storage_instructions_public=? WHERE id=?`)
    .run(c.titleId,c.descriptionId,d.titleEn||c.titleId,d.descriptionEn||c.descriptionId,c.priceAmount||null,c.priceType||'contact_for_quote',c.cattleCode||null,c.breed||null,c.sex||null,c.ageMonths||null,c.bodyWeightKg||null,c.healthSummary||null,c.reproductiveSummary||null,c.netWeightKg||null,c.ingredients||null,c.nutrition||null,c.targetLivestock||null,c.feedingInstructions||null,c.storageInstructions||null,rev.product_id);
   const ownerId=((await db.prepare(`SELECT owner_profile_id FROM products WHERE id=?`).get(rev.product_id)) as any)?.owner_profile_id;
   if(ownerId&&c.ownerConsent&&c.ownerName&&c.ownerWhatsapp){await db.prepare(`UPDATE owner_profiles SET display_name=?,whatsapp_number=?,consent_status='granted',verification_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(c.ownerName,c.ownerWhatsapp,d.ownerContactVerified?'verified':'pending',ownerId);}
   await db.prepare(`DELETE FROM marketplace_links WHERE product_id=?`).run(rev.product_id);
   if(c.marketplaceShopee)await db.prepare(`INSERT INTO marketplace_links (id,product_id,channel,destination_url,is_active) VALUES (?,?,?,?,1)`).run(crypto.randomUUID(),rev.product_id,'shopee',c.marketplaceShopee);
   if(c.marketplaceTokopedia)await db.prepare(`INSERT INTO marketplace_links (id,product_id,channel,destination_url,is_active) VALUES (?,?,?,?,1)`).run(crypto.randomUUID(),rev.product_id,'tokopedia',c.marketplaceTokopedia);
   await db.prepare(`DELETE FROM product_media WHERE product_id=?`).run(rev.product_id);
   for(const [index,url] of (c.mediaUrls||[]).entries())await db.prepare(`INSERT INTO product_media (id,product_id,url,alt_text,sort_order) VALUES (?,?,?,?,?)`).run(crypto.randomUUID(),rev.product_id,url,c.titleId,index);
  }else if(d.decision==='reject'){
   await db.prepare(`UPDATE products SET moderation_status='rejected',public_visibility=0,updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(rev.product_id);
  }else{
   await db.prepare(`UPDATE products SET moderation_status='needs_revision',updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(rev.product_id);
  }
  await db.prepare(`INSERT INTO review_actions (id,revision_id,reviewer_id,action,note) VALUES (?,?,?,?,?)`).run(crypto.randomUUID(),id,actor.id,d.decision,d.note||null);
  await audit(actor.id,`product.${d.decision}`,'product',rev.product_id,{revisionId:id});
  return NextResponse.json({ok:true,status});
 }catch(e:any){return NextResponse.json({error:e?.issues?.[0]?.message||'Proses review gagal.'},{status:400});}
}
