import SiteHeader from '@/components/site-header';
import SiteFooter from '@/components/site-footer';
import { MapPin, MessageCircle, Mail } from 'lucide-react';
import { getDb } from '@/lib/db';
import { cmsPage } from '@/lib/queries';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function Contact({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ notice?: string }> }) {
  const { locale } = await params;
  const sp = await searchParams;
  const en = locale === 'en';
  const setting = (await getDb().prepare(`SELECT setting_value FROM system_settings WHERE setting_key='public_contact_whatsapp'`).get()) as any;
  const contact = setting?.setting_value || '';
  const cms = await cmsPage('contact');
  const title = cms ? (en && cms.title_en ? cms.title_en : cms.title_id) : (en ? 'Official contact and information.' : 'Kontak dan informasi resmi.');
  const body = cms ? (en && cms.body_en ? cms.body_en : cms.body_id) : (en ? 'Contact the program team for general information, collaboration, or help with product listings.' : 'Hubungi pengelola program untuk informasi umum, kerja sama, atau bantuan terkait katalog produk.');
  return <><SiteHeader locale={locale}/><main><section className="page-band"><div className="container"><div className="eyebrow">CONTACT</div><h1 className="h1 text-forest-900 mt-3">{title}</h1><p className="text-muted mt-4 max-w-2xl">{body}</p></div></section><section className="section"><div className="container grid lg:grid-cols-2 gap-8"><div className="surface p-7"><h2 className="h3 text-forest-900">{en?'Location information':'Informasi lokasi'}</h2><div className="flex gap-4 mt-6"><div className="icon-tile"><MapPin/></div><div><div className="font-extrabold">Kalurahan Banyurejo</div><p className="text-sm text-muted">Kapanewon Tempel, Kabupaten Sleman, Daerah Istimewa Yogyakarta.</p></div></div><div className="notice mt-7">{en?'Public contact details are shown only after configuration by the authorized program administrator.':'Kontak publik hanya ditampilkan setelah dikonfigurasi oleh admin program yang berwenang.'}</div></div><div className="surface p-7"><h2 className="h3 text-forest-900">{en?'Contact the program team':'Kontak pengelola'}</h2><p className="text-sm text-muted mt-3">{en?'Use the official group contact for general questions and product discovery.':'Gunakan kontak resmi kelompok untuk pertanyaan umum dan informasi produk.'}</p>{sp.notice==='contact-unavailable'&&<div className="notice mt-4">{en?'The official WhatsApp contact is not configured yet.':'Nomor WhatsApp resmi belum dikonfigurasi.'}</div>}{contact?<Link className="btn btn-primary mt-6" href={`/api/outbound/contact?locale=${locale}`}><MessageCircle size={17}/>{en?'Contact via WhatsApp':'Hubungi melalui WhatsApp'}</Link>:<div className="grid gap-4 mt-6"><div className="flex gap-3 items-center"><MessageCircle className="text-forest-700"/><span className="text-sm font-bold">WhatsApp: belum dikonfigurasi</span></div><div className="flex gap-3 items-center"><Mail className="text-forest-700"/><span className="text-sm font-bold">Email: belum dikonfigurasi</span></div></div>}</div></div></section></main><SiteFooter locale={locale}/></>;
}
