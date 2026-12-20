import { Suspense } from 'react';
import Link from 'next/link';
import SiteHeader from '@/components/site-header';
import SiteFooter from '@/components/site-footer';
import ProductCard from '@/components/product-card';
import CatalogFilterSheet from '@/components/catalog-filter-sheet';
import { CatalogCategoryPills, CatalogResultsShell } from '@/components/catalog-results-shell';
import { publicProducts } from '@/lib/queries';
import { getDb } from '@/lib/db';
import { isSellerLivestockCategory } from '@/lib/utils';
import { Search, SlidersHorizontal, PackageSearch } from 'lucide-react';

export const dynamic = 'force-dynamic';

/**
 * Public Product Catalog page (Bahasa Indonesia).
 * - Mobile: Compact 2-column grid + interactive bottom-sheet Filter Pop-up.
 * - Desktop: Sticky left filter sidebar + 2-3 column grid.
 * - When "Semua kategori" is active: Non-Sapi products (Pakan, Inseminator, Tali Medis)
 *   are placed on top, separated by a visual page-break from Live Cattle (Pedet, Pejantan, Indukan) below.
 */
export default async function Catalog({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    category?: string;
    group?: string;
    availability?: string;
    sex?: string;
    minAge?: string;
    maxAge?: string;
    minWeight?: string;
    maxWeight?: string;
    page?: string;
  }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  const PAGE_SIZE = 12;
  const currentPage = Math.max(1, Number(sp.page || 1) || 1);

  const products = publicProducts({
    q: sp.q,
    category: sp.category,
    group: sp.group,
    availability: sp.availability,
    sex: sp.sex,
    minAge: sp.minAge ? Number(sp.minAge) : undefined,
    maxAge: sp.maxAge ? Number(sp.maxAge) : undefined,
    minWeight: sp.minWeight ? Number(sp.minWeight) : undefined,
    maxWeight: sp.maxWeight ? Number(sp.maxWeight) : undefined,
    locale: 'id',
  });

  const db = getDb();
  const groups = db
    .prepare(`SELECT slug, name_id FROM partner_groups WHERE kind='farmer_group'`)
    .all() as Array<{ slug: string; name_id: string }>;

  // Determine which innovation categories currently have at least 1 visible non-sold product
  const visibleCatRows = db
    .prepare(
      `SELECT c.slug, COUNT(*) AS cnt
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.moderation_status = 'published'
         AND p.public_visibility = 1
         AND p.availability_status != 'sold'
       GROUP BY c.slug`
    )
    .all() as Array<{ slug: string; cnt: number }>;

  const visibleCatSet = new Set(visibleCatRows.map((r) => r.slug));
  const totalVisibleCount = visibleCatRows.reduce((sum, r) => sum + Number(r.cnt || 0), 0);

  const ALL_CATEGORIES = [
    { slug: 'complete-feed', shortLabel: 'Pakan', label: 'Pakan (Complete Feed)', isInnovation: true },
    { slug: 'alat-deteksi-estrus-ib', shortLabel: 'Inseminator', label: 'Inseminator (Deteksi Estrus & IB)', isInnovation: true },
    { slug: 'tali-medis', shortLabel: 'Tali Medis', label: 'Tali Medis', isInnovation: true },
    { slug: 'pedet-sapi', shortLabel: 'Pedet', label: 'Pedet', isInnovation: false },
    { slug: 'pejantan-sapi', shortLabel: 'Pejantan', label: 'Pejantan', isInnovation: false },
    { slug: 'indukan-sapi', shortLabel: 'Indukan', label: 'Indukan', isInnovation: false },
  ];

  // Hide innovation category filters whenever all products in that innovation category are hidden
  const visibleCategories = ALL_CATEGORIES.filter(
    (c) => !c.isInnovation || visibleCatSet.has(c.slug)
  );

  const isAllCategories = !sp.category;
  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedProducts = isAllCategories
    ? products
    : products.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const nonCattleProducts = isAllCategories ? products.filter((p) => !isSellerLivestockCategory(p.category)) : [];
  const cattleProducts = isAllCategories ? products.filter((p) => isSellerLivestockCategory(p.category)) : [];

  function buildPageHref(nextPage: number) {
    const qs = new URLSearchParams();
    if (sp.q) qs.set('q', sp.q);
    if (sp.category) qs.set('category', sp.category);
    if (sp.group) qs.set('group', sp.group);
    if (sp.availability) qs.set('availability', sp.availability);
    if (sp.sex) qs.set('sex', sp.sex);
    if (sp.minAge) qs.set('minAge', sp.minAge);
    if (sp.maxAge) qs.set('maxAge', sp.maxAge);
    if (sp.minWeight) qs.set('minWeight', sp.minWeight);
    if (sp.maxWeight) qs.set('maxWeight', sp.maxWeight);
    if (nextPage > 1) qs.set('page', String(nextPage));
    const str = qs.toString();
    return str ? `/${locale}/products?${str}` : `/${locale}/products`;
  }

  return (
    <>
      <SiteHeader locale={locale} />
      <main className="bg-ivory">
        {/* TOP GREEN HERO BAND (Mobile & Desktop) */}
        <section className="bg-forest-900 text-white py-7 sm:py-9 lg:py-12 border-b border-forest-800">
          <div className="container">
            <div className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-harvest">
              KATALOG PRODUK • SEDYOFARM
            </div>
            <h1 className="h1 text-white mt-1.5 lg:mt-2 text-[22px] leading-snug lg:text-4xl">
              Pakan, Inseminator, Tali Medis &amp; Ternak Sapi
            </h1>
            <p className="hidden lg:block text-white/80 max-w-2xl mt-3.5 text-sm sm:text-base">
              Jelajahi pakan lengkap (Complete Feed), profil inovasi penelitian FKH UGM, serta ternak sapi hidup (Pedet,
              Pejantan, Indukan) langsung dari peternak Banyurejo.
            </p>
          </div>
        </section>

        {/* MOBILE SEARCH + FILTER BUTTON + CATEGORY PILLS STRIP */}
        <section className="bg-white border-b border-line py-3.5 lg:hidden">
          <div className="container space-y-3">
            <div className="flex items-center gap-2">
              <form method="get" action={`/${locale}/products`} className="relative flex-1">
                <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className="input !bg-ivory !pl-9 !min-h-[42px] w-full text-sm !border-line/80"
                  name="q"
                  defaultValue={sp.q}
                  placeholder="Cari ternak, pakan, alat..."
                />
              </form>
              <CatalogFilterSheet
                locale={locale}
                groups={groups}
                categoryOptions={visibleCategories}
                values={sp}
              />
            </div>

            <Suspense fallback={null}>
              <CatalogCategoryPills
                locale={locale}
                activeCategory={sp.category || ''}
                totalVisibleCount={totalVisibleCount}
                categories={visibleCategories}
                variant="mobile"
              />
            </Suspense>
          </div>
        </section>

        <section className="py-5 sm:py-8 lg:py-12">
          <div className="container grid lg:grid-cols-[260px_1fr] gap-8">
            {/* DESKTOP SIDEBAR FILTER */}
            <form
              className="hidden lg:block bg-white rounded-2xl border border-line p-5 space-y-4 self-start sticky top-24 shadow-card"
              method="get"
            >
              <div className="flex items-center gap-2 font-extrabold text-forest-900">
                <SlidersHorizontal size={18} /> Filter Katalog
              </div>
              <div className="field">
                <label className="label">Kata kunci</label>
                <input className="input" name="q" defaultValue={sp.q} placeholder="Cari ternak, pakan, alat..." />
              </div>
              <div className="field">
                <label className="label">Kategori</label>
                <select className="input" name="category" defaultValue={sp.category || ''}>
                  <option value="">Semua kategori</option>
                  {visibleCategories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label">Kelompok Mitra</label>
                <select className="input" name="group" defaultValue={sp.group || ''}>
                  <option value="">Semua kelompok</option>
                  {groups.map((g) => (
                    <option key={g.slug} value={g.slug}>
                      {g.name_id}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="label">Jenis Kelamin (Sapi)</label>
                <select className="input" name="sex" defaultValue={sp.sex || ''}>
                  <option value="">Semua (Jantan / Betina)</option>
                  <option value="Jantan">Jantan</option>
                  <option value="Betina">Betina</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="field">
                  <label className="label">Umur Min</label>
                  <input className="input" type="number" min={0} name="minAge" defaultValue={sp.minAge || ''} placeholder="bln" />
                </div>
                <div className="field">
                  <label className="label">Umur Maks</label>
                  <input className="input" type="number" min={0} name="maxAge" defaultValue={sp.maxAge || ''} placeholder="bln" />
                </div>
                <div className="field">
                  <label className="label">Bobot Min</label>
                  <input className="input" type="number" min={0} name="minWeight" defaultValue={sp.minWeight || ''} placeholder="kg" />
                </div>
                <div className="field">
                  <label className="label">Bobot Maks</label>
                  <input className="input" type="number" min={0} name="maxWeight" defaultValue={sp.maxWeight || ''} placeholder="kg" />
                </div>
              </div>
              <div className="field">
                <label className="label">Ketersediaan</label>
                <select className="input" name="availability" defaultValue={sp.availability || ''}>
                  <option value="">Semua status</option>
                  <option value="available">Tersedia</option>
                  <option value="sold">Terjual</option>
                </select>
              </div>
              <button className="btn btn-primary w-full" type="submit">
                <Search size={16} /> Terapkan Filter
              </button>
              <Link href={`/${locale}/products`} className="btn btn-outline w-full">
                Reset Filter
              </Link>
            </form>

            <div>
              {/* DESKTOP 1-CLICK CATEGORY PILL TABS (STAYS STATIC ON FILTERING) */}
              <Suspense fallback={null}>
                <CatalogCategoryPills
                  locale={locale}
                  activeCategory={sp.category || ''}
                  totalVisibleCount={totalVisibleCount}
                  categories={visibleCategories}
                  variant="desktop"
                />
              </Suspense>

              {/* SCOPED SKELETON HANDOFF AREA (RED BOX ONLY WHEN ALREADY ON /id/products) */}
              <Suspense fallback={null}>
                <CatalogResultsShell>
                  <div className="hidden lg:flex flex-wrap justify-between items-center gap-3 mb-5">
                <div>
                  <div className="font-extrabold text-forest-900">{products.length} produk ditemukan</div>
                  <p className="text-xs text-muted mt-0.5">
                    Menampilkan produk publik; data bertanda DEMO bukan stok aktual.
                  </p>
                </div>
                <div className="text-xs text-muted">Urutan: Unggulan &amp; terbaru</div>
              </div>

              {!products.length ? (
                <div className="empty">
                  <PackageSearch size={32} className="mx-auto mb-3" />
                  <div className="font-extrabold">Produk tidak ditemukan</div>
                  <p className="text-sm mt-2">Coba ubah kata kunci atau reset filter pencarian Anda.</p>
                </div>
              ) : isAllCategories ? (
                <div className="space-y-6 lg:space-y-8">
                  {/* SECTION 1: NON-CATTLE PRODUCTS (TOP) */}
                  {nonCattleProducts.length > 0 && (
                    <div>
                      <div className="mb-3 lg:mb-4 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-extrabold tracking-[0.08em] uppercase text-forest-900/80 lg:eyebrow">
                            PRODUK NON-SAPI (PAKAN &amp; INOVASI FKH UGM)
                          </div>
                          <h2 className="hidden lg:block h3 text-forest-900 mt-1">
                            Pakan, Inseminator &amp; Tali Medis
                          </h2>
                        </div>
                        <span className="hidden lg:inline-flex pill pill-green">{nonCattleProducts.length} produk</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
                        {nonCattleProducts.map((p) => (
                          <ProductCard key={p.id} p={p} locale={locale} />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* VISUAL PAGE-BREAK BETWEEN NON-CATTLE AND CATTLE */}
                  {nonCattleProducts.length > 0 && cattleProducts.length > 0 && (
                    <div className="relative py-1 lg:py-2 flex items-center gap-3 lg:gap-4" role="separator">
                      <div className="h-px flex-1 bg-line" />
                      <span className="text-[10px] lg:text-[11px] font-extrabold tracking-widest uppercase text-forest-900 px-3 py-1 rounded-full bg-harvest">
                        Produk Ternak Sapi Hidup
                      </span>
                      <div className="h-px flex-1 bg-line" />
                    </div>
                  )}

                  {/* SECTION 2: LIVE CATTLE PRODUCTS (BOTTOM) */}
                  {cattleProducts.length > 0 && (
                    <div>
                      <div className="mb-3 lg:mb-4 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-extrabold tracking-[0.08em] uppercase text-forest-900/80 lg:eyebrow">
                            PRODUK TERNAK SAPI HIDUP (PEDET, PEJANTAN &amp; INDUKAN)
                          </div>
                          <h2 className="hidden lg:block h3 text-forest-900 mt-1">Pedet, Pejantan &amp; Indukan</h2>
                        </div>
                        <span className="hidden lg:inline-flex pill pill-green">{cattleProducts.length} ternak</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
                        {cattleProducts.map((p) => (
                          <ProductCard key={p.id} p={p} locale={locale} />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
                    {pagedProducts.map((p) => (
                      <ProductCard key={p.id} p={p} locale={locale} />
                    ))}
                  </div>
                  {totalPages > 1 && (
                    <nav
                      aria-label="Navigasi halaman produk"
                      className="flex items-center justify-between pt-4 border-t border-line"
                    >
                      <Link
                        href={buildPageHref(Math.max(1, safePage - 1))}
                        aria-disabled={safePage <= 1}
                        className={`btn btn-outline !min-h-[38px] !py-1.5 !px-4 text-xs ${
                          safePage <= 1 ? 'pointer-events-none opacity-45' : ''
                        }`}
                      >
                        ← Sebelumnya
                      </Link>
                      <span className="text-xs font-bold text-muted">
                        Halaman {safePage} dari {totalPages}
                      </span>
                      <Link
                        href={buildPageHref(Math.min(totalPages, safePage + 1))}
                        aria-disabled={safePage >= totalPages}
                        className={`btn btn-outline !min-h-[38px] !py-1.5 !px-4 text-xs ${
                          safePage >= totalPages ? 'pointer-events-none opacity-45' : ''
                        }`}
                      >
                        Berikutnya →
                      </Link>
                    </nav>
                  )}
                </div>
              )}
                </CatalogResultsShell>
              </Suspense>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
