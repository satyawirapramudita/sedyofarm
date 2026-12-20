import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import SiteHeader from '@/components/site-header';
import SiteFooter from '@/components/site-footer';
import { getDb } from '@/lib/db';
import { isCmsPageVisible } from '@/lib/queries';
import { getSiteImages } from '@/lib/site-images';
import { CalendarDays, ArrowRight } from 'lucide-react';

export const revalidate = 60;

/**
 * Public Activities (Kegiatan) page — 1:1 with Figma "Public / Kegiatan" (103:286 & MP3).
 * Features:
 * - Full-bleed dark photo hero banner
 * - Horizontal editorial documentation cards on desktop (stacked on mobile)
 * - Closing CTA band
 */
export default async function Activities({ params }: { params: Promise<{ locale: string }> }) {
  if (!(await isCmsPageVisible('activities'))) notFound();
  const { locale } = await params;
  const siteImg = await getSiteImages();
  const activities = (await getDb()
    .prepare(
      `SELECT a.*, g.name_id AS group_name_id
       FROM activities a
       LEFT JOIN partner_groups g ON g.id = a.partner_group_id
       WHERE a.is_published = 1
       ORDER BY COALESCE(a.event_date, a.created_at::text) DESC, a.created_at DESC`
    )
    .all()) as any[];

  return (
    <>
      <SiteHeader locale={locale} />
      <main>
        {/* 1. HERO BANNER (MATCHES FIGMA PUBLIC / KEGIATAN) */}
        <section className="relative overflow-hidden bg-forest-900 text-white">
          <div className="relative min-h-[280px] sm:min-h-[320px] flex items-center">
            <Image
              src={siteImg['activities.hero']}
              alt="Dokumentasi Kegiatan Lapangan Aksara Peduli FKH UGM"
              fill
              priority
              sizes="100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-forest-950/90 via-forest-900/75 to-forest-900/50" />
            <div className="container-page relative z-10 py-14 sm:py-16">
              <div className="text-[11px] font-extrabold tracking-widest uppercase text-harvest">
                DOKUMENTASI KEGIATAN • AKSARA PEDULI FKH UGM
              </div>
              <h1 className="display mt-2 max-w-3xl">Cerita dan Dokumentasi Kegiatan Lapangan.</h1>
              <p className="text-white/85 text-sm sm:text-base max-w-2xl mt-4">
                Arsip artikel dokumentasi pelatihan, pengobatan masal sapi, pendampingan kelompok ternak, dan penerapan
                teknologi tepat guna di Kalurahan Banyurejo.
              </p>
            </div>
          </div>
        </section>

        {/* 2. EDITORIAL ARTICLE LIST (HORIZONTAL ON DESKTOP, STACKED ON MOBILE) */}
        <section className="section">
          <div className="container space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="font-extrabold text-forest-900 text-sm sm:text-base">
                {activities.length} Artikel Dokumentasi Kegiatan
              </div>
              <span className="text-xs text-muted">Diurutkan dari terbaru</span>
            </div>

            {activities.length ? (
              <div className="space-y-5">
                {activities.map((a) => (
                  <article
                    className="card card-hover overflow-hidden grid md:grid-cols-12"
                    key={a.id}
                  >
                    <Link
                      href={`/id/activities/${a.slug}`}
                      className="md:col-span-5 lg:col-span-4 relative block aspect-[16/10] md:aspect-auto md:min-h-[220px] bg-ivory"
                    >
                      <Image
                        src={a.image_url || siteImg['activities.fallback']}
                        alt={a.title_id}
                        fill
                        sizes="(max-width: 768px) 100vw, 35vw"
                        className="object-cover"
                      />
                    </Link>
                    <div className="md:col-span-7 lg:col-span-8 p-5 sm:p-7 flex flex-col justify-between gap-4">
                      <div>
                        <Link href={`/id/activities/${a.slug}`}>
                          <h2 className="h3 text-forest-900 leading-snug hover:underline">{a.title_id}</h2>
                        </Link>
                        <p className="text-sm text-muted mt-3 leading-relaxed line-clamp-3">{a.summary_id}</p>
                      </div>
                      <div className="pt-4 border-t border-line flex items-center justify-between gap-3">
                        <span className="text-xs text-muted font-medium">
                          {a.group_name_id || 'Aksara Peduli FKH UGM'}
                        </span>
                        <Link
                          href={`/id/activities/${a.slug}`}
                          className="inline-flex items-center gap-1.5 text-sm font-extrabold text-forest-700 hover:underline"
                        >
                          Baca Dokumentasi <ArrowRight size={14} />
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty">
                <CalendarDays size={32} className="mx-auto mb-3" />
                <div className="font-extrabold">Dokumentasi sedang disiapkan</div>
                <p className="text-sm mt-2">Artikel akan tampil setelah dipublikasikan oleh Super Admin program.</p>
              </div>
            )}
          </div>
        </section>

        {/* 3. CLOSING CTA */}
        <section className="pb-16">
          <div className="container">
            <div className="rounded-3xl bg-forest-900 text-white p-8 sm:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="max-w-xl space-y-2">
                <h2 className="h3 text-white">Jelajahi Produk &amp; Mitra Kelompok Ternak Banyurejo.</h2>
                <p className="text-white/80 text-sm">
                  Lihat katalog ternak sapi hidup, complete feed, serta inovasi paten FKH UGM.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <Link href={`/${locale}/products`} className="btn btn-yellow">
                  Buka Katalog Produk <ArrowRight size={16} />
                </Link>
                <Link href={`/${locale}/partners`} className="btn bg-white text-forest-900">
                  Kenali Kolaborator
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
