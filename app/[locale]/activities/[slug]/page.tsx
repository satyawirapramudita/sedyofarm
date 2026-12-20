import Link from 'next/link';
import { notFound } from 'next/navigation';
import SiteHeader from '@/components/site-header';
import SiteFooter from '@/components/site-footer';
import { getDb } from '@/lib/db';
import { isCmsPageVisible } from '@/lib/queries';
import { ArrowLeft, ArrowRight } from 'lucide-react';

export const revalidate = 60;

/**
 * Dynamic Article Detail template for Kegiatan (/id/activities/[slug]).
 * Renders full article metadata, featured documentation photo, summary callout,
 * article body narrative, related activities, and catalog CTA.
 */
export default async function ActivityDetail({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  if (!(await isCmsPageVisible('activities'))) notFound();
  const { locale, slug } = await params;
  const db = getDb();

  const article = (await db
    .prepare(
      `SELECT a.*, g.name_id AS group_name, g.location AS group_location
       FROM activities a
       LEFT JOIN partner_groups g ON g.id = a.partner_group_id
       WHERE a.slug = ? AND a.is_published = 1`
    )
    .get(slug)) as any;

  if (!article) notFound();

  const related = (await db
    .prepare(
      `SELECT a.id, a.slug, a.title_id, a.event_date, g.name_id AS group_name
       FROM activities a
       LEFT JOIN partner_groups g ON g.id = a.partner_group_id
       WHERE a.is_published = 1 AND a.id != ?
       ORDER BY COALESCE(a.event_date, a.created_at::text) DESC
       LIMIT 3`
    )
    .all(article.id)) as any[];

  let galleryUrls: string[] = [];
  try {
    const parsed = JSON.parse(article.gallery_urls_json || '[]');
    if (Array.isArray(parsed)) galleryUrls = parsed.filter((u) => typeof u === 'string' && u.length > 0);
  } catch {
    galleryUrls = [];
  }

  return (
    <>
      <SiteHeader locale={locale} />
      <main className="bg-white">
        <section className="page-band">
          <div className="container">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div className="breadcrumb !mb-0">
                <Link href="/id">Home</Link>
                <span>/</span>
                <Link href="/id/activities">Kegiatan</Link>
                <span>/</span>
                <span className="truncate max-w-xs sm:max-w-md">{article.title_id}</span>
              </div>
              <Link href="/id/activities" className="btn btn-outline !min-h-[38px] !py-1.5 !px-4 text-xs">
                <ArrowLeft size={14} /> Kembali ke Daftar Kegiatan
              </Link>
            </div>

            <h1 className="h1 text-forest-900 mt-2 max-w-4xl">{article.title_id}</h1>
          </div>
        </section>

        <section className="section">
          <div className="container space-y-10">
            {article.image_url && (
              <figure className="space-y-2.5">
                <div className="rounded-2xl overflow-hidden border border-line bg-ivory">
                  <img
                    src={article.image_url}
                    alt={article.title_id}
                    className="w-full max-h-[520px] object-cover"
                  />
                </div>
                {article.image_caption && (
                  <figcaption className="text-xs text-muted">{article.image_caption}</figcaption>
                )}
              </figure>
            )}

            <div className="grid lg:grid-cols-[1fr_340px] gap-10 items-start">
              <article className="space-y-6">
                <div className="bg-ivory border-l-4 border-forest-700 rounded-r-xl p-5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-forest-700 mb-2">
                    Ringkasan Kegiatan
                  </div>
                  <p className="text-base font-semibold text-forest-900 leading-relaxed">{article.summary_id}</p>
                </div>

                {article.body_id ? (
                  <div className="prose max-w-none text-ink leading-relaxed whitespace-pre-line">
                    {article.body_id}
                  </div>
                ) : (
                  <p className="text-sm text-muted leading-relaxed">
                    Dokumentasi lengkap kegiatan ini dikelola oleh tim Super Admin Aksara Peduli FKH UGM bersama pengurus kelompok ternak mitra di Kalurahan Banyurejo.
                  </p>
                )}
                {galleryUrls.length > 0 && (
                  <div className="pt-4 space-y-3">
                    <h2 className="h3 text-forest-900">Galeri Dokumentasi Kegiatan</h2>
                    <div className="grid sm:grid-cols-3 gap-4">
                      {galleryUrls.map((url, idx) => (
                        <img
                          key={`${url}-${idx}`}
                          src={url}
                          alt={`${article.title_id} — dokumentasi ${idx + 1}`}
                          className="w-full aspect-[4/3] object-cover rounded-xl border border-line"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </article>

              <aside className="space-y-5">
                <div className="bg-forest-900 text-white rounded-2xl p-5 space-y-3">
                  <div className="font-extrabold text-base">Jelajahi Produk Banyurejo</div>
                  <p className="text-xs text-white/80">
                    Temukan ternak sapi (Pedet, Pejantan, Indukan), Complete Feed, serta inovasi paten FKH UGM.
                  </p>
                  <Link href="/id/products" className="btn btn-yellow w-full">
                    Buka Halaman Produk <ArrowRight size={15} />
                  </Link>
                </div>

                {related.length > 0 && (
                  <div className="card p-5 space-y-3">
                    <div className="font-extrabold text-forest-900 text-sm">Kegiatan Terkait Lainnya</div>
                    <div className="space-y-2.5">
                      {related.map((r) => (
                        <Link
                          key={r.id}
                          href={`/id/activities/${r.slug}`}
                          className="block p-3 rounded-xl bg-ivory hover:bg-ivory/70 transition"
                        >
                          <div className="text-[11px] text-muted font-semibold">
                            {r.event_date || 'Aksara Peduli'} • {r.group_name || 'Banyurejo'}
                          </div>
                          <div className="text-xs font-extrabold text-forest-900 mt-1">{r.title_id}</div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
