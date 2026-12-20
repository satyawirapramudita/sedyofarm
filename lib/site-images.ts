import fs from 'node:fs';
import path from 'node:path';
import { getDb } from './db';

export const SITE_IMAGE_SLOTS = [
  // Home (/id)
  { key: 'home.hero', page: 'Home (/id)', label: 'Hero Banner Utama', ratio: '16:9', aspectClass: 'aspect-[16/9]', hint: 'Banner full-bleed paling atas dengan overlay hijau gelap' },
  { key: 'home.collabBg', page: 'Home (/id)', label: 'Background Section Kolaborator', ratio: '16:9', aspectClass: 'aspect-[16/9]', hint: 'Latar belakang foto dengan HeroGradientOverlay' },
  { key: 'home.collabSedyoMakmur', page: 'Home (/id)', label: 'Kartu Sedyo Makmur (Home)', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Foto di sisi kiri kartu Sedyo Makmur pada Home' },
  { key: 'home.collabSedyoManunggal', page: 'Home (/id)', label: 'Kartu Sedyo Manunggal (Home)', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Foto di sisi kiri kartu Sedyo Manunggal pada Home' },
  { key: 'home.featuredPedet', page: 'Home (/id)', label: '4 Produk Unggulan — Pedet / Sapi', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Kartu unggulan Pedet / Sapi Berkualitas' },
  { key: 'home.featuredFeed', page: 'Home (/id)', label: '4 Produk Unggulan — Complete Feed', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Kartu unggulan Complete Feed Sapi Potong' },
  { key: 'home.featuredTali', page: 'Home (/id)', label: '4 Produk Unggulan — Tali Medis', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Kartu unggulan Tali Medis Penanganan Distokia' },
  { key: 'home.featuredInseminator', page: 'Home (/id)', label: '4 Produk Unggulan — Inseminator', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Kartu unggulan Alat Bantu Deteksi Estrus & IB' },
  { key: 'home.activityGallery1', page: 'Home (/id)', label: 'Galeri Kegiatan 1 — Pengobatan Masal', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Pengobatan Masal & Pemeriksaan Sapi' },
  { key: 'home.activityGallery2', page: 'Home (/id)', label: 'Galeri Kegiatan 2 — Complete Feed', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Pelatihan Pembuatan Complete Feed' },
  { key: 'home.activityGallery3', page: 'Home (/id)', label: 'Galeri Kegiatan 3 — Deteksi Estrus', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Aplikasi Alat Deteksi Estrus & IB' },
  { key: 'home.activityGallery4', page: 'Home (/id)', label: 'Galeri Kegiatan 4 — Tali Medis', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Pelatihan SOP Tali Medis Distokia' },
  { key: 'home.activityGallery5', page: 'Home (/id)', label: 'Galeri Kegiatan 5 — Sosialisasi', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Sosialisasi Kesehatan & Reproduksi' },
  { key: 'home.activityGallery6', page: 'Home (/id)', label: 'Galeri Kegiatan 6 — Pemeriksaan USG', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Pemeriksaan Kebuntingan & USG' },

  // Kolaborator (/id/partners)
  { key: 'partners.hero', page: 'Kolaborator (/id/partners)', label: 'Hero Banner Kolaborator', ratio: '16:9', aspectClass: 'aspect-[16/9]', hint: 'Banner atas halaman Kolaborator' },
  { key: 'partners.sedyoMakmur', page: 'Kolaborator (/id/partners)', label: 'Foto Kelompok Sedyo Makmur', ratio: '16:10', aspectClass: 'aspect-[16/10]', hint: 'Tampil di halaman Kolaborator & Detail Sedyo Makmur' },
  { key: 'partners.sedyoManunggal', page: 'Kolaborator (/id/partners)', label: 'Foto Kelompok Sedyo Manunggal', ratio: '16:10', aspectClass: 'aspect-[16/10]', hint: 'Tampil di halaman Kolaborator & Detail Sedyo Manunggal' },

  // Kegiatan (/id/activities)
  { key: 'activities.hero', page: 'Kegiatan (/id/activities)', label: 'Hero Banner Kegiatan', ratio: '16:9', aspectClass: 'aspect-[16/9]', hint: 'Banner atas halaman Dokumentasi Kegiatan' },
  { key: 'activities.fallback', page: 'Kegiatan (/id/activities)', label: 'Fallback Foto Artikel', ratio: '16:10', aspectClass: 'aspect-[16/10]', hint: 'Dipakai jika artikel tidak memiliki foto utama' },

  // Global Fallback
  { key: 'products.fallback', page: 'Produk & Global', label: 'Fallback Foto Produk', ratio: '4:3', aspectClass: 'aspect-[4/3]', hint: 'Dipakai jika produk belum memiliki foto' },
] as const;

export type SiteImageKey = (typeof SITE_IMAGE_SLOTS)[number]['key'];
export type SiteImagesMap = Record<SiteImageKey, string>;

const DEFAULT_IMAGES: SiteImagesMap = {
  'home.hero': '/images/aksara/hero-aksara.jpg',
  'home.collabBg': '/images/aksara/hero-aksara.jpg',
  'home.collabSedyoMakmur': '/images/aksara/sedyo-makmur.jpg',
  'home.collabSedyoManunggal': '/images/aksara/sedyo-manunggal.jpg',
  'home.featuredPedet': '/images/aksara/pedet-sapi.jpg',
  'home.featuredFeed': '/images/aksara/complete-feed.jpg',
  'home.featuredTali': '/images/aksara/tali-medis.jpg',
  'home.featuredInseminator': '/images/aksara/inseminator.jpg',
  'home.activityGallery1': '/images/aksara/pedet-sapi.jpg',
  'home.activityGallery2': '/images/aksara/complete-feed.jpg',
  'home.activityGallery3': '/images/aksara/inseminator.jpg',
  'home.activityGallery4': '/images/aksara/tali-medis.jpg',
  'home.activityGallery5': '/images/aksara/kegiatan-sosialisasi.jpg',
  'home.activityGallery6': '/images/aksara/kegiatan-usg.jpg',
  'partners.hero': '/images/aksara/hero-aksara.jpg',
  'partners.sedyoMakmur': '/images/aksara/sedyo-makmur.jpg',
  'partners.sedyoManunggal': '/images/aksara/sedyo-manunggal.jpg',
  'activities.hero': '/images/aksara/sedyo-makmur.jpg',
  'activities.fallback': '/images/aksara/hero-aksara.jpg',
  'products.fallback': '/images/aksara/pedet-sapi.jpg',
};

export const SITE_IMAGES_CONFIG_PATH = path.join(process.cwd(), 'lib', 'site-images.json');
const SETTING_KEY = 'site_images_json';

function readFileDefaults(): SiteImagesMap {
  try {
    const raw = fs.readFileSync(SITE_IMAGES_CONFIG_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SiteImagesMap>;
    return { ...DEFAULT_IMAGES, ...parsed };
  } catch {
    return { ...DEFAULT_IMAGES };
  }
}

/**
 * Reads static image assignments: merges built-in `lib/site-images.json` defaults
 * with any persisted Super Admin overrides stored in Supabase PostgreSQL (`system_settings`).
 */
export async function getSiteImages(): Promise<SiteImagesMap> {
  const base = readFileDefaults();
  if (!process.env.DATABASE_URL) return base;
  try {
    const row = (await getDb()
      .prepare(`SELECT setting_value FROM system_settings WHERE setting_key = ?`)
      .get(SETTING_KEY)) as { setting_value?: string } | undefined;
    if (row?.setting_value) {
      const parsed = JSON.parse(row.setting_value) as Partial<SiteImagesMap>;
      return { ...base, ...parsed };
    }
  } catch {
    // Fall back gracefully to file defaults
  }
  return base;
}

/**
 * Persists updated image mappings into PostgreSQL (`system_settings`) so changes
 * survive across Vercel serverless invocations, and mirrors to `lib/site-images.json` in dev.
 */
export async function saveSiteImages(nextMap: SiteImagesMap, updatedBy?: string) {
  const serialized = JSON.stringify(nextMap);
  if (process.env.DATABASE_URL) {
    await getDb()
      .prepare(
        `INSERT INTO system_settings (setting_key, setting_value, is_sensitive, updated_by, updated_at)
         VALUES (?, ?, 0, ?, NOW())
         ON CONFLICT (setting_key) DO UPDATE SET
           setting_value = EXCLUDED.setting_value,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`
      )
      .run(SETTING_KEY, serialized, updatedBy || null);
  }
  if (process.env.NODE_ENV !== 'production') {
    try {
      fs.writeFileSync(SITE_IMAGES_CONFIG_PATH, `${JSON.stringify(nextMap, null, 2)}\n`, 'utf8');
    } catch {
      // Ignore read-only filesystem
    }
  }
}
