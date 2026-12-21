import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, audit } from '@/lib/db';
import { publicProducts } from '@/lib/queries';
import { revalidatePublicCatalog } from '@/lib/revalidate';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import {
  slugify,
  isValidIndonesianPhone,
  normalizeIndonesianPhone,
  validateExternalUrl,
  isSellerLivestockCategory,
  isValidMediaUrl,
} from '@/lib/utils';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  return NextResponse.json({
    products: await publicProducts({
      q: sp.get('q') || undefined,
      category: sp.get('category') || undefined,
      group: sp.get('group') || undefined,
      availability: sp.get('availability') || undefined,
      sex: sp.get('sex') || undefined,
      minAge: sp.get('minAge') ? Number(sp.get('minAge')) : undefined,
      maxAge: sp.get('maxAge') ? Number(sp.get('maxAge')) : undefined,
      minWeight: sp.get('minWeight') ? Number(sp.get('minWeight')) : undefined,
      maxWeight: sp.get('maxWeight') ? Number(sp.get('maxWeight')) : undefined,
      locale: 'id',
    }),
  });
}

const productSchema = z.object({
  categorySlug: z.enum([
    'pedet-sapi',
    'pejantan-sapi',
    'indukan-sapi',
    'complete-feed',
    'tali-medis',
    'alat-deteksi-estrus-ib',
  ]),
  partnerGroupId: z.string(),
  titleId: z.string().trim().min(5, 'Nama produk minimal 5 karakter.').max(150),
  descriptionId: z.string().trim().min(10, 'Deskripsi minimal 10 karakter.').max(3000),
  priceAmount: z.number().int().positive().nullable().optional(),
  priceUnit: z.string().trim().max(40).optional().nullable(),
  priceType: z.enum(['fixed', 'negotiable', 'contact_for_quote']).default('contact_for_quote'),
  displayMode: z.enum(['commercial', 'research_showcase']).optional(),
  cattleCode: z.string().optional(),
  breed: z.string().optional(),
  sex: z.enum(['Jantan', 'Betina']).optional(),
  ageMonths: z.number().int().min(0).max(240).optional(),
  bodyWeightKg: z.number().positive().optional(),
  healthSummary: z.string().max(1000).optional(),
  reproductiveSummary: z.string().max(1000).optional(),
  contactPersonMode: z.enum(['self', 'other_seller']).default('self'),
  contactSellerId: z.string().max(100).optional().nullable(),
  ownerName: z.string().optional(),
  ownerWhatsapp: z
    .string()
    .min(9)
    .max(16)
    .refine(isValidIndonesianPhone, 'Nomor WhatsApp harus berupa nomor Indonesia yang valid.')
    .optional()
    .or(z.literal('')),
  ownerConsent: z.boolean().optional(),
  netWeightKg: z.number().positive().optional(),
  ingredients: z.string().optional(),
  nutrition: z.string().optional(),
  targetLivestock: z.string().optional(),
  feedingInstructions: z.string().optional(),
  storageInstructions: z.string().optional(),
  marketplaceShopee: z.string().url().optional().or(z.literal('')),
  marketplaceTokopedia: z.string().url().optional().or(z.literal('')),
  mediaUrls: z
    .array(z.string().max(2048).refine(isValidMediaUrl, 'URL gambar harus berasal dari unggahan resmi atau Supabase Storage.'))
    .max(8)
    .optional(),
});

/**
 * POST /api/products
 * Creates a new product listing.
 * - Sellers can only create live cattle (Pedet, Pejantan, Indukan), published directly.
 * - Admin / Super Admin can create both live cattle (on behalf of a seller/admin contact)
 *   and non-cattle products (Complete Feed, Tali Medis, Inseminator) with priceUnit & displayMode.
 */
export async function POST(req: NextRequest) {
  const user = await requireRole(['seller', 'admin', 'super_admin']);
  if (!user) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  try {
    const parsed = productSchema.parse(await req.json());
    const d = {
      ...parsed,
      ownerWhatsapp: parsed.ownerWhatsapp ? normalizeIndonesianPhone(parsed.ownerWhatsapp) : undefined,
    };
    const db = getDb();

    const group = (await db.prepare(`SELECT id FROM partner_groups WHERE id=?`).get(d.partnerGroupId)) as any;
    if (!group || (user.role === 'seller' && user.partnerGroupId !== d.partnerGroupId)) {
      return NextResponse.json({ error: 'Kelompok tidak sesuai dengan akun.' }, { status: 403 });
    }

    const isLivestock = isSellerLivestockCategory(d.categorySlug);
    const isAdmin = user.role === 'admin' || user.role === 'super_admin';
    if (!isLivestock && user.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Hanya Super Admin yang dapat mengelola produk non-sapi (Pakan, Inseminator, Tali Medis).' },
        { status: 403 }
      );
    }

    let resolvedOwnerName = d.ownerName?.trim() || '';
    let resolvedOwnerWhatsapp = d.ownerWhatsapp || '';
    let resolvedContactSellerId: string | null = null;

    if (isLivestock) {
      if (d.contactPersonMode === 'other_seller') {
        if (!d.contactSellerId) {
          return NextResponse.json(
            { error: 'Silakan pilih akun penjual atau admin sebagai Contact Person.' },
            { status: 400 }
          );
        }
        const cpUser = (
          isAdmin
            ? await db
                .prepare(
                  `SELECT id, display_name, whatsapp_number
                   FROM users
                   WHERE id=? AND account_status='active' AND role IN ('seller','admin','super_admin')`
                )
                .get(d.contactSellerId)
            : await db
                .prepare(
                  `SELECT id, display_name, whatsapp_number
                   FROM users
                   WHERE id=? AND account_status='active' AND role = 'seller' AND partner_group_id = ?`
                )
                .get(d.contactSellerId, user.partnerGroupId || '')
        ) as any;
        if (!cpUser) {
          return NextResponse.json(
            {
              error: isAdmin
                ? 'Akun penjual/admin Contact Person tidak ditemukan atau tidak aktif.'
                : 'Contact Person hanya dapat dipilih dari peternak aktif dalam kelompok ternak yang sama.',
            },
            { status: 400 }
          );
        }
        if (!cpUser.whatsapp_number || !isValidIndonesianPhone(cpUser.whatsapp_number)) {
          return NextResponse.json(
            { error: 'Akun penjual/admin yang dipilih belum memiliki nomor WhatsApp aktif.' },
            { status: 400 }
          );
        }
        if (!isAdmin && !d.ownerConsent) {
          return NextResponse.json({ error: 'Persetujuan Contact Person wajib dicentang.' }, { status: 400 });
        }
        resolvedOwnerName = cpUser.display_name;
        resolvedOwnerWhatsapp = normalizeIndonesianPhone(cpUser.whatsapp_number);
        resolvedContactSellerId = cpUser.id;
      } else {
        const selfRow = (await db.prepare(`SELECT display_name, whatsapp_number FROM users WHERE id=?`).get(user.id)) as any;
        if (isAdmin) {
          resolvedOwnerName = resolvedOwnerName || selfRow?.display_name || user.displayName;
          if (!resolvedOwnerWhatsapp && selfRow?.whatsapp_number && isValidIndonesianPhone(selfRow.whatsapp_number)) {
            resolvedOwnerWhatsapp = normalizeIndonesianPhone(selfRow.whatsapp_number);
          }
        } else {
          // For sellers in 'self' mode, always enforce their verified profile contact from DB
          resolvedOwnerName = selfRow?.display_name || user.displayName;
          resolvedOwnerWhatsapp =
            selfRow?.whatsapp_number && isValidIndonesianPhone(selfRow.whatsapp_number)
              ? normalizeIndonesianPhone(selfRow.whatsapp_number)
              : '';
        }
        resolvedContactSellerId = user.id;
        if (!resolvedOwnerName || !resolvedOwnerWhatsapp) {
          return NextResponse.json(
            { error: 'Nama dan nomor WhatsApp Contact Person wajib dilengkapi (isi di Profil atau pilih kontak).' },
            { status: 400 }
          );
        }
      }
    }

    if (d.marketplaceShopee && !validateExternalUrl(d.marketplaceShopee, 'shopee')) {
      return NextResponse.json({ error: 'Tautan Shopee harus berasal dari domain resmi.' }, { status: 400 });
    }
    if (d.marketplaceTokopedia && !validateExternalUrl(d.marketplaceTokopedia, 'tokopedia')) {
      return NextResponse.json({ error: 'Tautan Tokopedia harus berasal dari domain resmi.' }, { status: 400 });
    }

    const category = (await db
      .prepare(`SELECT id, commercialization_required FROM categories WHERE slug=? AND is_active=1`)
      .get(d.categorySlug)) as any;
    if (!category) return NextResponse.json({ error: 'Kategori tidak tersedia.' }, { status: 400 });
    if (category.commercialization_required && !isAdmin) {
      return NextResponse.json(
        { error: 'Kategori teknologi penelitian hanya dapat dikelola admin.' },
        { status: 403 }
      );
    }

    const productId = randomUUID();
    const slug = `${slugify(d.titleId)}-${productId.slice(0, 6)}`;
    const directPublish = isLivestock || isAdmin;
    const moderationStatus = directPublish ? 'published' : 'pending_review';
    const publicVisibility = directPublish ? 1 : 0;
    const revisionStatus = directPublish ? 'approved' : 'pending_review';
    const commercializationStatus = 'not_applicable';

    let ownerId: string | null = null;
    if (isLivestock || (resolvedOwnerName && resolvedOwnerWhatsapp)) {
      ownerId = randomUUID();
      await db
        .prepare(
          `INSERT INTO owner_profiles (
             id, display_name, partner_group_id, whatsapp_number,
             consent_status, verification_status, contact_seller_id, created_by
           ) VALUES (?, ?, ?, ?, 'granted', 'verified', ?, ?)`
        )
        .run(ownerId, resolvedOwnerName, d.partnerGroupId, resolvedOwnerWhatsapp, resolvedContactSellerId, user.id);
    }

    await db
      .prepare(
        `INSERT INTO products (
           id, slug, category_id, partner_group_id, created_by, owner_profile_id,
           title_id, description_id, price_amount_idr, price_unit, price_type,
           moderation_status, availability_status, commercialization_status,
           is_demo, public_visibility, published_at,
           cattle_code, breed, sex, age_months, body_weight_kg,
           health_summary_public, reproductive_summary_public,
           net_weight_kg, ingredients_public, nutrition_highlights_public,
           target_livestock, feeding_instructions_public, storage_instructions_public
         ) VALUES (
           ?, ?, ?, ?, ?, ?,
           ?, ?, ?, ?, ?,
           ?, 'available', ?,
           0, ?, CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE NULL END,
           ?, ?, ?, ?, ?,
           ?, ?,
           ?, ?, ?,
           ?, ?, ?
         )`
      )
      .run(
        productId,
        slug,
        category.id,
        d.partnerGroupId,
        user.id,
        ownerId,
        d.titleId,
        d.descriptionId,
        d.priceAmount ?? null,
        d.priceUnit || null,
        d.priceType,
        moderationStatus,
        commercializationStatus,
        publicVisibility,
        publicVisibility,
        d.cattleCode || null,
        d.breed || null,
        d.sex || null,
        d.ageMonths ?? null,
        d.bodyWeightKg ?? null,
        d.healthSummary || null,
        d.reproductiveSummary || null,
        d.netWeightKg ?? null,
        d.ingredients || null,
        d.nutrition || null,
        d.targetLivestock || null,
        d.feedingInstructions || null,
        d.storageInstructions || null
      );

    const mediaUrls = d.mediaUrls || [];
    const insertMedia = db.prepare(
      `INSERT INTO product_media (id, product_id, url, alt_text, sort_order) VALUES (?, ?, ?, ?, ?)`
    );
    for (let i = 0; i < mediaUrls.length; i++) {
      await insertMedia.run(randomUUID(), productId, mediaUrls[i], d.titleId, i);
    }

    if (d.marketplaceShopee) {
      await db
        .prepare(
          `INSERT INTO marketplace_links (id, product_id, channel, destination_url, is_active) VALUES (?, ?, 'shopee', ?, 1)`
        )
        .run(randomUUID(), productId, d.marketplaceShopee);
    }
    if (d.marketplaceTokopedia) {
      await db
        .prepare(
          `INSERT INTO marketplace_links (id, product_id, channel, destination_url, is_active) VALUES (?, ?, 'tokopedia', ?, 1)`
        )
        .run(randomUUID(), productId, d.marketplaceTokopedia);
    }

    const revisionId = randomUUID();
    await db
      .prepare(
        `INSERT INTO product_revisions (id, product_id, submitted_by, revision_no, status, content_snapshot_json)
         VALUES (?, ?, ?, 1, ?, ?)`
      )
      .run(revisionId, productId, user.id, revisionStatus, JSON.stringify(d));

    await audit(user.id, directPublish ? 'product.published_direct' : 'product.submitted', 'product', productId, {
      category: d.categorySlug,
      status: moderationStatus,
      contactPersonMode: d.contactPersonMode,
      contactSellerId: resolvedContactSellerId,
    });
    revalidatePublicCatalog();

    return NextResponse.json({ ok: true, productId, revisionId, status: moderationStatus }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.issues?.[0]?.message || 'Gagal mengirim produk.' }, { status: 400 });
  }
}
