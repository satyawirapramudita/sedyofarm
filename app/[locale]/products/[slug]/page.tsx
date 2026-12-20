import Link from 'next/link';
import { notFound } from 'next/navigation';
import SiteHeader from '@/components/site-header';
import SiteFooter from '@/components/site-footer';
import OutboundLink from '@/components/outbound-link';
import ProductGallery from '@/components/product-gallery';
import { getProductBySlug } from '@/lib/queries';
import { formatCurrency, isSellerLivestockCategory } from '@/lib/utils';
import { BadgeCheck, ChevronRight, ShieldCheck, ExternalLink, ArrowLeft } from 'lucide-react';

export const dynamic = 'force-dynamic';

/**
 * Public Product Detail page — mirrors the two finalized Figma templates:
 * 1) Detail Produk Ternak Sapi (Pedet, Pejantan, Indukan):
 *    Photo gallery, 2x2 spec grid, Riwayat Kesehatan & Reproduksi, Kontak Peternak/Admin + WA CTA.
 * 2) Detail Produk Pakan & Inovasi (Complete Feed, Inseminator, Tali Medis):
 *    Photo gallery, Harga + Satuan or Showcase Riset, Deskripsi & Spesifikasi, Shopee/Tokopedia & WA Admin CTA.
 */
export default async function ProductDetail({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const p = await getProductBySlug(slug, 'id');
  if (!p) notFound();

  const links = (p.marketplaceLinks || []) as Array<{ channel: string; url: string }>;
  const mediaList: Array<{ id: string; url: string; alt: string | null }> =
    p.media && p.media.length > 0
      ? p.media
      : [
          {
            id: 'main',
            url:
              p.imageUrl ||
              'https://images.unsplash.com/photo-1516467508483-a7212febe31a?auto=format&fit=crop&w=1200&q=80',
            alt: p.imageAlt || p.title,
          },
        ];

  const available = p.availability === 'available';
  const isSold = p.availability === 'sold';
  const isCattle = isSellerLivestockCategory(p.category);
  const isInnovation = p.category === 'tali-medis' || p.category === 'alat-deteksi-estrus-ib';
  const isResearchShowcase = isInnovation && p.commercialization !== 'approved';

  return (
    <>
      <SiteHeader locale={locale} />
      <main className="bg-ivory/40">
        <div className="container pt-6 pb-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <Link href={`/${locale}/products`} className="inline-flex items-center gap-1.5 font-extrabold text-forest-900">
              <ArrowLeft size={14} /> Kembali ke Katalog Produk
            </Link>
            <span className="text-muted">•</span>
            <div className="breadcrumb !m-0">
              <Link href={`/${locale}`}>Beranda</Link>
              <ChevronRight size={13} />
              <Link href={`/${locale}/products`}>Produk</Link>
              <ChevronRight size={13} />
              <span>{p.title}</span>
            </div>
          </div>
        </div>

        <section className="container pb-16">
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* LEFT COLUMN: GALLERY + HEALTH / SPECS */}
            <div className="lg:col-span-7 space-y-5">
              <ProductGallery media={mediaList} fallbackAlt={p.title} isDemo={p.isDemo} />

              {p.isDemo && (
                <div className="notice">
                  Ini adalah data demonstrasi. Foto dan informasi bukan bukti ketersediaan produk aktual.
                </div>
              )}

              {isCattle ? (
                <div className="card p-6 space-y-3">
                  <div className="font-extrabold text-forest-900 flex items-center gap-2">
                    <BadgeCheck size={18} /> Riwayat Kesehatan &amp; Reproduksi
                  </div>
                  <p className="text-sm text-ink whitespace-pre-wrap">
                    {p.cattle.health || 'Belum ada catatan kesehatan khusus yang ditambahkan.'}
                  </p>
                  {p.cattle.reproductive && (
                    <p className="text-sm text-muted whitespace-pre-wrap border-t border-line pt-3">
                      {p.cattle.reproductive}
                    </p>
                  )}
                </div>
              ) : (
                <div className="card p-6 space-y-4">
                  <div className="font-extrabold text-forest-900">Deskripsi &amp; Spesifikasi Produk</div>
                  <p className="text-sm text-ink whitespace-pre-wrap">{p.description}</p>

                  {p.category === 'complete-feed' && (
                    <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-line text-sm">
                      {[
                        ['Berat bersih', p.feed.netWeightKg ? `${p.feed.netWeightKg} kg` : 'Belum diisi'],
                        ['Target ternak', p.feed.target || 'Sapi potong / ruminansia'],
                        ['Komposisi', p.feed.ingredients || 'Hijauan fermentasi & konsentrat'],
                        ['Informasi nutrisi', p.feed.nutrition || 'Nutrisi seimbang'],
                      ].map(([k, v]) => (
                        <div key={k} className="bg-ivory rounded-xl p-3">
                          <div className="text-xs text-muted">{k}</div>
                          <div className="font-bold mt-0.5">{v}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {isInnovation && (
                    <div className="bg-ivory rounded-xl p-4 space-y-2 border border-line">
                      <div className="flex items-center gap-2 font-extrabold text-forest-900 text-sm">
                        <ShieldCheck size={17} /> Informasi Kekayaan Intelektual
                      </div>
                      <div className="text-sm font-bold">
                        {p.innovation.patentNumber || 'Nomor KI perlu dikonfirmasi'}
                      </div>
                      <div className="text-xs text-muted">
                        Pemegang: {p.innovation.patentHolder || 'Universitas Gadjah Mada'}
                      </div>
                      {p.innovation.safety && <p className="text-xs text-muted pt-1">{p.innovation.safety}</p>}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: SUMMARY CARD + SPECS + CONTACT / CTA */}
            <div className="lg:col-span-5 space-y-5">
              <div className="card p-6 space-y-5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="pill pill-green">{p.categoryLabel}</span>
                  <span className={`pill ${available && !isResearchShowcase ? 'pill-green' : 'pill-yellow'}`}>
                    {isResearchShowcase
                      ? 'Showcase Riset'
                      : available
                      ? 'Tersedia'
                      : p.availability === 'sold'
                      ? 'Terjual'
                      : 'Tidak tersedia'}
                  </span>
                  {!isCattle && <span className="pill pill-yellow">Dikelola Admin FKH UGM</span>}
                </div>

                <div>
                  <h1 className="h2 text-forest-900">{p.title}</h1>
                  <div className="text-2xl text-forest-900 font-extrabold mt-3">
                    {p.isDemo
                      ? 'Data demonstrasi'
                      : p.priceAmount
                      ? `${formatCurrency(p.priceAmount, 'id')}${p.priceUnit ? ` ${p.priceUnit}` : ''}`
                      : 'Hubungi untuk informasi harga'}
                  </div>
                  {isCattle && (
                    <p className="text-xs text-muted mt-1">
                      Harga penawaran (dapat dinegosiasikan langsung via WhatsApp).
                    </p>
                  )}
                </div>

                {isCattle && (
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    {[
                      ['Identitas Ternak', p.cattle.code || '—'],
                      ['Jenis Kelamin', p.cattle.sex || '—'],
                      ['Umur', p.cattle.ageMonths != null ? `${p.cattle.ageMonths} Bulan` : '—'],
                      ['Bobot Badan', p.cattle.weightKg != null ? `${p.cattle.weightKg} kg` : '—'],
                    ].map(([k, v]) => (
                      <div key={k} className="bg-ivory rounded-xl p-3">
                        <div className="text-xs text-muted">{k}</div>
                        <div className="font-extrabold text-forest-900 mt-0.5">{v}</div>
                      </div>
                    ))}
                  </div>
                )}

                {(isCattle || p.owner?.name) && (
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-1">
                    <div className="text-[10px] font-extrabold tracking-wider uppercase text-forest-900">
                      Kontak Penanggung Jawab
                    </div>
                    <div className="font-extrabold text-forest-900">
                      {p.owner?.name || p.groupName}
                    </div>
                    <div className="text-xs text-muted">
                      {isCattle ? `${p.groupName} • ${p.groupLocation}` : 'Aksara Peduli • FKH UGM'}
                    </div>
                  </div>
                )}

                <div className="space-y-3 pt-1">
                  {isSold ? (
                    <button
                      type="button"
                      disabled
                      className="btn w-full bg-slate-200 text-slate-600 border border-slate-300 cursor-not-allowed"
                    >
                      Terjual
                    </button>
                  ) : isCattle ? (
                    p.owner?.verified && !p.isDemo ? (
                      <a className="btn btn-primary w-full" href={`/api/outbound/owner/${p.id}`}>
                        Hubungi via WhatsApp <ExternalLink size={16} />
                      </a>
                    ) : (
                      <button className="btn btn-primary w-full btn-disabled" disabled>
                        Kontak pemilik belum tersedia
                      </button>
                    )
                  ) : (
                    <>
                      {links.length > 0 &&
                        links.map((l) => (
                          <OutboundLink
                            key={l.channel}
                            href={l.url}
                            productId={p.id}
                            channel={l.channel}
                            groupId={p.groupSlug}
                            className="btn btn-primary w-full"
                          >
                            Beli di {l.channel === 'shopee' ? 'Shopee' : 'Tokopedia'}
                          </OutboundLink>
                        ))}
                      {p.owner?.verified && !p.isDemo && (
                        <a
                          className={`btn w-full ${links.length > 0 ? 'btn-outline' : 'btn-primary'}`}
                          href={`/api/outbound/owner/${p.id}`}
                        >
                          Hubungi via WhatsApp <ExternalLink size={16} />
                        </a>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="card p-4 text-xs text-muted">
                Transaksi dilakukan langsung dengan peternak atau melalui tautan marketplace resmi. sedyofarm berfungsi
                sebagai katalog informasi &amp; penghubung Program Aksara Peduli FKH UGM.
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
