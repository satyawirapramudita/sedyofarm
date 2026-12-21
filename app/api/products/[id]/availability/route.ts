import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, audit } from '@/lib/db';
import { revalidatePublicCatalog } from '@/lib/revalidate';
import { isSellerLivestockCategory } from '@/lib/utils';
import { z } from 'zod';
const bodySchema=z.object({availability:z.enum(['available','sold','out_of_stock','preorder_open','preorder_closed'])});
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 const user=await requireRole(['seller','admin','super_admin']); if(!user) return NextResponse.json({error:'Akses ditolak.'},{status:403});
 try{
  const {id}=await params; const input=bodySchema.parse(await req.json()); const db=getDb();
  const row=(await db.prepare(`SELECT p.id,p.created_by,p.partner_group_id,p.moderation_status,c.slug category_slug FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=?`).get(id)) as any;
  if(!row) return NextResponse.json({error:'Produk tidak ditemukan.'},{status:404});
  if(!isSellerLivestockCategory(row.category_slug) && user.role!=='super_admin') return NextResponse.json({error:'Hanya Super Admin yang dapat mengubah status produk non-sapi.'},{status:403});
  if(user.role==='seller' && (row.created_by!==user.id || row.partner_group_id!==user.partnerGroupId)) return NextResponse.json({error:'Anda tidak memiliki akses ke produk ini.'},{status:403});
  if(row.moderation_status!=='published') return NextResponse.json({error:'Hanya produk terbit yang dapat diubah statusnya.'},{status:400});
  const allowed=['pedet-sapi','pejantan-sapi','indukan-sapi','complete-feed','tali-medis','alat-deteksi-estrus-ib'].includes(row.category_slug)?['available','sold','out_of_stock']:[];
  if(!allowed.includes(input.availability))return NextResponse.json({error:'Status ketersediaan tidak sesuai dengan kategori produk.'},{status:400});
  await db.prepare(`UPDATE products SET availability_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(input.availability,id);
  await audit(user.id,'product.availability_changed','product',id,{availability:input.availability});
  revalidatePublicCatalog();
  return NextResponse.json({ok:true,availability:input.availability});
 }catch(e:any){return NextResponse.json({error:e?.issues?.[0]?.message||'Status gagal diperbarui.'},{status:400});}
}
