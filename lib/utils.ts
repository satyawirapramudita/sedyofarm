export function formatCurrency(value?: number | null, locale = 'id') {
  if (value == null) return locale === 'en' ? 'Contact for price' : 'Hubungi untuk harga';
  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
}
export function safeLocale(value?: string) { return value === 'en' ? 'en' : 'id'; }
export function slugify(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 70);
}
export function validateExternalUrl(value: string, channel: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return false;
    const host = url.hostname.toLowerCase();
    if (channel === 'shopee') return ['shopee.co.id', 'www.shopee.co.id', 'shp.ee'].includes(host);
    if (channel === 'tokopedia') return ['tokopedia.com', 'www.tokopedia.com', 'tk.tokopedia.com'].includes(host);
    return false;
  } catch { return false; }
}
export const SELLER_LIVESTOCK_SLUGS = ['pedet-sapi', 'pejantan-sapi', 'indukan-sapi'] as const;
export type SellerLivestockSlug = (typeof SELLER_LIVESTOCK_SLUGS)[number];

/**
 * Checks whether a category slug belongs to seller-managed livestock categories
 * (Pedet, Pejantan, or Indukan).
 */
export function isSellerLivestockCategory(slug?: string | null): slug is SellerLivestockSlug {
  return typeof slug === 'string' && (SELLER_LIVESTOCK_SLUGS as readonly string[]).includes(slug);
}

export const categoryLabels: Record<string, {id:string;en:string}> = {
  'pedet-sapi': { id: 'Pedet', en: 'Calves' },
  'pejantan-sapi': { id: 'Pejantan', en: 'Bulls' },
  'indukan-sapi': { id: 'Indukan', en: 'Cows / Dams' },
  'complete-feed': { id: 'Complete Feed', en: 'Complete Feed' },
  'tali-medis': { id: 'Tali Medis', en: 'Dystocia Aid' },
  'alat-deteksi-estrus-ib': { id: 'Alat Deteksi Estrus & IB', en: 'Estrus Detection & AI Aid' }
};

export function normalizeIndonesianPhone(input: string) {
  const cleaned = input.trim().replace(/[\s()-]/g, '');
  if (cleaned.startsWith('+62')) return cleaned;
  if (cleaned.startsWith('62')) return `+${cleaned}`;
  if (cleaned.startsWith('0')) return `+62${cleaned.slice(1)}`;
  return `+62${cleaned}`;
}
export function isValidIndonesianPhone(input: string) {
  return /^\+62[0-9]{8,13}$/.test(normalizeIndonesianPhone(input));
}

/**
 * Validates product media URLs against a strict allowlist:
 * - Local static/uploaded paths under `/images/` or `/uploads/` (no traversal)
 * - HTTPS URLs hosted on the configured Supabase Storage public bucket (or `*.supabase.co/storage/v1/object/public/`)
 */
export function isValidMediaUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048 || trimmed.includes('..')) return false;
  if (/^\/(images|uploads)\/[a-zA-Z0-9._/-]+$/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const configuredSupabase = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (configuredSupabase) {
      const expectedOrigin = new URL(configuredSupabase).origin;
      return parsed.origin === expectedOrigin && parsed.pathname.startsWith('/storage/v1/object/public/');
    }
    return parsed.hostname.endsWith('.supabase.co') && parsed.pathname.startsWith('/storage/v1/object/public/');
  } catch {
    return false;
  }
}
