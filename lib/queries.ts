import { getDb } from './db';

export type ProductRow = any;

export interface PublicProductFilters {
  q?: string;
  category?: string;
  group?: string;
  availability?: string;
  sex?: string;
  minAge?: number;
  maxAge?: number;
  minWeight?: number;
  maxWeight?: number;
  locale?: string;
  includeSold?: boolean;
}

/**
 * Fetches published public products with full filtering (keyword, category,
 * partner group, availability, cattle sex, age range, and weight range).
 */
export async function publicProducts(filters: PublicProductFilters = {}) {
  const db = getDb();
  const where = [`p.moderation_status='published'`, `p.public_visibility=1`];
  const params: any[] = [];

  if (filters.q) {
    where.push(`(p.title_id ILIKE ? OR p.description_id ILIKE ? OR COALESCE(p.cattle_code,'') ILIKE ?)`);
    params.push(`%${filters.q}%`, `%${filters.q}%`, `%${filters.q}%`);
  }
  if (filters.category) {
    where.push(`c.slug=?`);
    params.push(filters.category);
  }
  if (filters.group) {
    where.push(`g.slug=?`);
    params.push(filters.group);
  }
  if (filters.availability === 'available') {
    where.push(`p.availability_status='available'`);
  } else if (filters.availability === 'sold') {
    where.push(`p.availability_status='sold'`);
  } else if (!filters.includeSold) {
    where.push(`p.availability_status != 'sold'`);
  }
  if (filters.sex === 'Jantan' || filters.sex === 'Betina') {
    where.push(`p.sex=?`);
    params.push(filters.sex);
  }
  if (typeof filters.minAge === 'number' && !Number.isNaN(filters.minAge)) {
    where.push(`p.age_months >= ?`);
    params.push(filters.minAge);
  }
  if (typeof filters.maxAge === 'number' && !Number.isNaN(filters.maxAge)) {
    where.push(`p.age_months <= ?`);
    params.push(filters.maxAge);
  }
  if (typeof filters.minWeight === 'number' && !Number.isNaN(filters.minWeight)) {
    where.push(`p.body_weight_kg >= ?`);
    params.push(filters.minWeight);
  }
  if (typeof filters.maxWeight === 'number' && !Number.isNaN(filters.maxWeight)) {
    where.push(`p.body_weight_kg <= ?`);
    params.push(filters.maxWeight);
  }

  const rows = (await db
    .prepare(
      `SELECT p.*, c.slug AS category_slug, c.name_id AS category_name_id, c.name_en AS category_name_en,
              g.slug AS group_slug, g.name_id AS group_name_id, g.name_en AS group_name_en, g.location AS group_location,
              o.display_name AS owner_name, o.barn_patch_reference AS owner_barn_patch,
              o.verification_status AS owner_verification, o.whatsapp_number AS owner_whatsapp,
              (SELECT url FROM product_media pm WHERE pm.product_id=p.id ORDER BY sort_order LIMIT 1) AS image_url,
              (SELECT alt_text FROM product_media pm WHERE pm.product_id=p.id ORDER BY sort_order LIMIT 1) AS image_alt
       FROM products p
       JOIN categories c ON c.id=p.category_id
       JOIN partner_groups g ON g.id=p.partner_group_id
       LEFT JOIN owner_profiles o ON o.id=p.owner_profile_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.is_featured DESC, p.created_at DESC`
    )
    .all(...params)) as ProductRow[];

  const productIds = rows.map((r) => r.id);
  const linksByProduct = new Map<string, Array<{ channel: string; url: string }>>();
  if (productIds.length > 0) {
    const placeholders = productIds.map(() => '?').join(',');
    const allLinks = await db
      .prepare(
        `SELECT product_id, channel, destination_url AS url
         FROM marketplace_links
         WHERE product_id IN (${placeholders}) AND is_active=1`
      )
      .all(...productIds);
    for (const l of allLinks) {
      const arr = linksByProduct.get(l.product_id) || [];
      arr.push({ channel: l.channel, url: l.url });
      linksByProduct.set(l.product_id, arr);
    }
  }

  return rows.map((r: any) => ({
    id: r.id,
    slug: r.slug,
    title: r.title_id,
    description: r.description_id,
    category: r.category_slug,
    categoryLabel: r.category_name_id,
    groupSlug: r.group_slug,
    groupName: r.group_name_id,
    groupLocation: r.group_location || 'Kalurahan Banyurejo, Tempel, Sleman',
    availability: r.availability_status,
    commercialization: r.commercialization_status,
    imageUrl: r.image_url,
    imageAlt: r.image_alt || r.title_id,
    featured: Boolean(r.is_featured),
    isDemo: Boolean(r.is_demo),
    priceAmount: r.price_amount_idr != null ? Number(r.price_amount_idr) : null,
    priceUnit: r.price_unit || null,
    priceType: r.price_type,
    cattle: {
      code: r.cattle_code,
      breed: r.breed,
      sex: r.sex,
      ageMonths: r.age_months,
      weightKg: r.body_weight_kg,
      health: r.health_summary_public,
      reproductive: r.reproductive_summary_public,
    },
    feed: {
      netWeightKg: r.net_weight_kg,
      ingredients: r.ingredients_public,
      nutrition: r.nutrition_highlights_public,
      target: r.target_livestock,
      feeding: r.feeding_instructions_public,
      storage: r.storage_instructions_public,
    },
    innovation: {
      patentNumber: r.patent_number,
      patentHolder: r.patent_holder,
      inventors: r.inventor_credits,
      summary: r.technical_summary_public,
      safety: r.safety_note,
      operatorNote: r.operator_requirement_note,
      leadTimeDays: r.lead_time_days,
    },
    owner:
      r.owner_name && r.owner_verification === 'verified'
        ? { name: r.owner_name, barnPatch: r.owner_barn_patch, verified: true }
        : null,
    marketplaceLinks: !r.is_demo ? linksByProduct.get(r.id) || [] : [],
    createdAt: r.created_at,
  }));
}

/**
 * Fetches a single published product by slug, including sold items so direct URL
 * access remains available while displaying the "Terjual" state.
 */
export async function getProductBySlug(slug: string, locale = 'id') {
  const all = await publicProducts({ locale, includeSold: true });
  const item = all.find((p) => p.slug === slug);
  if (!item) return null;
  const media = (await getDb()
    .prepare(`SELECT id, url, alt_text AS alt FROM product_media WHERE product_id=? ORDER BY sort_order ASC`)
    .all(item.id)) as Array<{ id: string; url: string; alt: string | null }>;
  return { ...item, media };
}

export type PublicPageVisibility = {
  home: boolean;
  partners: boolean;
  activities: boolean;
  products: true;
};

const MAIN_CMS_PAGES: Array<{
  id: string;
  key: 'home' | 'partners' | 'activities' | 'products';
  title: string;
  body: string;
}> = [
  {
    id: 'cms-home',
    key: 'home',
    title: 'Home (Halaman Utama)',
    body: 'Halaman utama Aksara Peduli FKH UGM. Jika dinonaktifkan, pengunjung melihat versi Empty State.',
  },
  {
    id: 'cms-partners',
    key: 'partners',
    title: 'Kolaborator',
    body: 'Halaman profil Kelompok Ternak Sedyo Makmur & Sedyo Manunggal. Jika dinonaktifkan, akses dan menu disembunyikan.',
  },
  {
    id: 'cms-activities',
    key: 'activities',
    title: 'Kegiatan',
    body: 'Halaman dokumentasi kegiatan lapangan Aksara. Jika dinonaktifkan, akses dan menu disembunyikan.',
  },
  {
    id: 'cms-products',
    key: 'products',
    title: 'Produk',
    body: 'Halaman katalog produk inti (Pakan, Inseminator, Tali Medis, & Ternak Sapi). Selalu aktif dan tidak dapat dinonaktifkan.',
  },
];

/**
 * Ensures the 4 canonical main public page keys (home, partners, activities, products)
 * exist in `cms_pages` and that `products` is always enabled.
 */
export async function ensureMainCmsPages() {
  const db = getDb();
  const ins = db.prepare(
    `INSERT INTO cms_pages (id, page_key, title_id, title_en, body_id, body_en, is_visible)
     VALUES (?, ?, ?, ?, ?, ?, 1)
     ON CONFLICT (page_key) DO NOTHING`
  );
  for (const p of MAIN_CMS_PAGES) {
    await ins.run(p.id, p.key, p.title, p.title, p.body, p.body);
  }
  await db.prepare(`UPDATE cms_pages SET is_visible = 1 WHERE page_key = 'products' AND is_visible = 0`).run();
}

export async function cmsPage(key: string) {
  return (await getDb().prepare('SELECT * FROM cms_pages WHERE page_key=?').get(key)) || null;
}

/**
 * Checks whether a public page key is currently visible (controlled by Super Admin CMS).
 * The `products` page is always visible and cannot be disabled.
 */
export async function isCmsPageVisible(key: string): Promise<boolean> {
  if (key === 'products') return true;
  if (!process.env.DATABASE_URL) return true;
  try {
    await ensureMainCmsPages();
    const row = (await getDb()
      .prepare('SELECT is_visible FROM cms_pages WHERE page_key=?')
      .get(key)) as { is_visible?: number } | undefined;
    return row ? row.is_visible !== 0 : true;
  } catch {
    return true;
  }
}

/**
 * Returns the visibility state of all 4 main public pages for navigation & route guards.
 */
export async function getPublicPageVisibility(): Promise<PublicPageVisibility> {
  if (!process.env.DATABASE_URL) {
    return { home: true, partners: true, activities: true, products: true };
  }
  try {
    await ensureMainCmsPages();
    const rows = (await getDb()
      .prepare(`SELECT page_key, is_visible FROM cms_pages WHERE page_key IN ('home','partners','activities','products')`)
      .all()) as Array<{ page_key: string; is_visible: number }>;
    const map = new Map(rows.map((r) => [r.page_key, r.is_visible !== 0]));
    return {
      home: map.get('home') ?? true,
      partners: map.get('partners') ?? true,
      activities: map.get('activities') ?? true,
      products: true,
    };
  } catch {
    return { home: true, partners: true, activities: true, products: true };
  }
}

/**
 * Checks whether the Home page is disabled by Super Admin (triggers UX-first Empty State).
 */
export async function areAllCmsPagesHidden(): Promise<boolean> {
  return !(await isCmsPageVisible('home'));
}
