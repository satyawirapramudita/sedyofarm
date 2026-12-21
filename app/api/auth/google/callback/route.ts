import { NextRequest,NextResponse } from 'next/server';import { getDb,audit } from '@/lib/db';import { randomUUID } from 'node:crypto';import { createSession } from '@/lib/auth';
export async function GET(req:NextRequest){
 const code=req.nextUrl.searchParams.get('code');const state=req.nextUrl.searchParams.get('state');const saved=req.cookies.get('banyurejo_oauth_state')?.value;
 const fail=(reason:string)=>NextResponse.redirect(new URL(`/auth/login?oauth=${encodeURIComponent(reason)}`,req.url));
 if(!code||!state||!saved||state!==saved)return fail('invalid-state');
 const clientId=process.env.GOOGLE_CLIENT_ID,clientSecret=process.env.GOOGLE_CLIENT_SECRET;if(!clientId||!clientSecret)return fail('not-configured');
 try{
  const redirectUri=`${process.env.APP_URL||req.nextUrl.origin}/api/auth/google/callback`;
  const tokenRes=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:clientId,client_secret:clientSecret,redirect_uri:redirectUri,grant_type:'authorization_code'})});
  if(!tokenRes.ok)return fail('token-failed');const token=await tokenRes.json();
  const infoRes=await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:`Bearer ${token.access_token}`}});if(!infoRes.ok)return fail('profile-failed');const info=await infoRes.json();
  if(!info.email||!info.email_verified||!info.sub)return fail('email-not-verified');const db=getDb();
  const user=(await db.prepare(`SELECT * FROM users WHERE lower(email)=lower(?) OR google_subject=?`).get(info.email,info.sub)) as any;
  if(!user){const group=(await db.prepare(`SELECT id FROM partner_groups WHERE slug='sedyo-makmur'`).get()) as any;const id=randomUUID();await db.prepare(`INSERT INTO users (id,email,google_subject,password_hash,display_name,role,account_status,partner_group_id) VALUES (?,?,?,?,?,'pending_seller','pending',?)`).run(id,info.email.toLowerCase(),info.sub,`google:${randomUUID()}`,info.name||info.email,group?.id||null);await audit(id,'seller.google_registered','user',id,{provider:'google'});}
  else if(!user.google_subject){
   // Prevent pre-account hijacking: invalidate any pre-registered unverified local password when linking Google on a pending account
   if(user.account_status==='pending'){
    await db.prepare(`UPDATE users SET google_subject=?,password_hash=?,token_version=COALESCE(token_version,1)+1 WHERE id=?`).run(info.sub,`google:${randomUUID()}`,user.id);
   }else{
    await db.prepare(`UPDATE users SET google_subject=? WHERE id=?`).run(info.sub,user.id);
   }
  }
  const refreshed=(await db.prepare(`SELECT * FROM users WHERE lower(email)=lower(?)`).get(info.email)) as any;
  const destination=refreshed.account_status==='active'?(refreshed.role==='admin'||refreshed.role==='super_admin'?'/admin/dashboard':'/seller/dashboard'):'/auth/complete';
  const response=NextResponse.redirect(new URL(destination,req.url));
  if(refreshed.account_status==='active'||refreshed.account_status==='pending')await createSession({id:refreshed.id,email:refreshed.email,displayName:refreshed.display_name,role:refreshed.role,accountStatus:refreshed.account_status,partnerGroupId:refreshed.partner_group_id});
  response.cookies.set('banyurejo_oauth_state','',{maxAge:0,path:'/'});return response;
 }catch{return fail('oauth-failed');}
}
