import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { getDb, audit } from '@/lib/db';
import { revalidatePublicCatalog } from '@/lib/revalidate';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import {
  isValidIndonesianPhone,
  normalizeIndonesianPhone,
  validateExternalUrl,
  isSellerLivestockCategory,
  isValidMediaUrl,
} from '@/lib/utils';

const schema = z.object({
  categorySlug: z.enum([
    'pedet-sapi',
    'pejantan-sapi',
    'indukan-sapi',
    'complete-feed',
    'tali-medis',
    'alat-deteksi-estrus-ib',
  ]),
  partnerGroupId: z.string(),
  titleId: z.string().trim().min(5).max(150),
  descriptionId: z.string().trim().min(10).max(3000),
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
 * PUT /api/products/[id]
 * Updates an existing product listing directly for live cattle (seller/admin)
 * and non-cattle products (admin/super_admin), including priceUnit & displayMode.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(['seller', 'admin', 'super_admin']);
  if (!user) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  try {
    const { id } = await params;
    const parsed = schema.parse(await req.json());
    const d = {
      ...parsed,
      ownerWhatsapp: parsed.ownerWhatsapp ? normalizeIndonesianPhone(parsed.ownerWhatsapp) : undefined,
    };
    const db = getDb();

    const row = (await db
      .prepare(`SELECT p.*, c.slug AS category_slug FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=?`)
      .get(id)) as any;
    if (!row) return NextResponse.json({ error: 'Produk tidak ditemukan.' }, { status: 404 });

    const isAdmin = user.role === 'admin' || user.role === 'super_admin';
    if (!isAdmin && (row.created_by !== user.id || row.partner_group_id !== user.partnerGroupId)) {
      return NextResponse.json({ error: 'Anda tidak memiliki akses ke listing ini.' }, { status: 403 });
    }
    if (!isAdmin && d.partnerGroupId !== user.partnerGroupId) {
      return NextResponse.json({ error: 'Kelompok tidak sesuai dengan akun Anda.' }, { status: 403 });
    }

    const isLivestock = isSellerLivestockCategory(d.categorySlug);
    const wasLivestock = isSellerLivestockCategory(row.category_slug);
    if ((!isLivestock || !wasLivestock) && user.role !== 'super_admin') {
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
          resolvedOwnerName = selfRow?.display_name || user.displayName;
          resolvedOwnerWhatsapp =
            selfRow?.whatsapp_number && isValidIndonesianPhone(selfRow.whatsapp_number)
              ? normalizeIndonesianPhone(selfRow.whatsapp_number)
              : '';
        }
        resolvedContactSellerId = user.id;
        if (!resolvedOwnerName || !resolvedOwnerWhatsapp) {
          return NextResponse.json({ error: 'Nama dan nomor WhatsApp Contact Person wajib dilengkapi.' }, { status: 400 });
        }
      }
    }

    if (d.marketplaceShopee && !validateExternalUrl(d.marketplaceShopee, 'shopee')) {
      return NextResponse.json({ error: 'Tautan Shopee harus berasal dari domain resmi.' }, { status: 400 });
    }
    if (d.marketplaceTokopedia && !validateExternalUrl(d.marketplaceTokopedia, 'tokopedia')) {
      return NextResponse.json({ error: 'Tautan Tokopedia harus berasal dari domain resmi.' }, { status: 400 });
    }

    const targetCategory = (await db
      .prepare(`SELECT id FROM categories WHERE slug=? AND is_active=1`)
      .get(d.categorySlug)) as any;
    if (!targetCategory) return NextResponse.json({ error: 'Kategori tidak tersedia.' }, { status: 400 });

    const revNo = Number(
      ((await db.prepare(`SELECT COALESCE(MAX(revision_no),0)+1 AS n FROM product_revisions WHERE product_id=?`).get(id)) as any)?.n || 1
    );
    const revisionId = randomUUID();

    if (isLivestock) {
      if (row.owner_profile_id) {
        await db
          .prepare(
            `UPDATE owner_profiles
             SET display_name=?, whatsapp_number=?, contact_seller_id=?,
                 consent_status='granted', verification_status='verified', updated_at=CURRENT_TIMESTAMP
             WHERE id=?`
          )
          .run(resolvedOwnerName, resolvedOwnerWhatsapp, resolvedContactSellerId, row.owner_profile_id);
      } else {
        const newOwnerId = randomUUID();
        await db
          .prepare(
            `INSERT INTO owner_profiles (
               id, display_name, partner_group_id, whatsapp_number,
               consent_status, verification_status, contact_seller_id, created_by
             ) VALUES (?, ?, ?, ?, 'granted', 'verified', ?, ?)`
          )
          .run(newOwnerId, resolvedOwnerName, d.partnerGroupId, resolvedOwnerWhatsapp, resolvedContactSellerId, user.id);
        await db.prepare(`UPDATE products SET owner_profile_id=? WHERE id=?`).run(newOwnerId, id);
      }

      await db
        .prepare(
          `UPDATE products
           SET category_id=?, partner_group_id=?, title_id=?, description_id=?,
               price_amount_idr=?, price_unit=?, price_type=?,
               cattle_code=?, breed=?, sex=?, age_months=?, body_weight_kg=?,
               health_summary_public=?, reproductive_summary_public=?,
               moderation_status='published', public_visibility=1, updated_at=CURRENT_TIMESTAMP
           WHERE id=?`
        )
        .run(
          targetCategory.id,
          d.partnerGroupId,
          d.titleId,
          d.descriptionId,
          d.priceAmount ?? null,
          d.priceUnit || null,
          d.priceType,
          d.cattleCode || null,
          d.breed || null,
          d.sex || null,
          d.ageMonths ?? null,
          d.bodyWeightKg ?? null,
          d.healthSummary || null,
          d.reproductiveSummary || null,
          id
        );
    } else {
      if (resolvedOwnerName && resolvedOwnerWhatsapp) {
        if (row.owner_profile_id) {
          await db
            .prepare(
              `UPDATE owner_profiles
               SET display_name=?, whatsapp_number=?,
                   consent_status='granted', verification_status='verified', updated_at=CURRENT_TIMESTAMP
               WHERE id=?`
            )
            .run(resolvedOwnerName, resolvedOwnerWhatsapp, row.owner_profile_id);
        } else {
          const newOwnerId = randomUUID();
          await db
            .prepare(
              `INSERT INTO owner_profiles (
                 id, display_name, partner_group_id, whatsapp_number,
                 consent_status, verification_status, contact_seller_id, created_by
               ) VALUES (?, ?, ?, ?, 'granted', 'verified', NULL, ?)`
            )
            .run(newOwnerId, resolvedOwnerName, d.partnerGroupId, resolvedOwnerWhatsapp, user.id);
          await db.prepare(`UPDATE products SET owner_profile_id=? WHERE id=?`).run(newOwnerId, id);
        }
      } else if (row.owner_profile_id) {
        await db.prepare(`UPDATE products SET owner_profile_id=NULL WHERE id=?`).run(id);
      }

      await db
        .prepare(
          `UPDATE products
           SET category_id=?, title_id=?, description_id=?,
               price_amount_idr=?, price_unit=?, price_type=?,
               net_weight_kg=?,
               ingredients_public=?, nutrition_highlights_public=?,
               target_livestock=?, feeding_instructions_public=?, storage_instructions_public=?,
               moderation_status='published', public_visibility=1, updated_at=CURRENT_TIMESTAMP
           WHERE id=?`
        )
        .run(
          targetCategory.id,
          d.titleId,
          d.descriptionId,
          d.priceAmount ?? null,
          d.priceUnit || null,
          d.priceType,
          d.netWeightKg ?? null,
          d.ingredients || null,
          d.nutrition || null,
          d.targetLivestock || null,
          d.feedingInstructions || null,
          d.storageInstructions || null,
          id
        );

      await db.prepare(`DELETE FROM marketplace_links WHERE product_id=?`).run(id);
      if (d.marketplaceShopee) {
        await db
          .prepare(
            `INSERT INTO marketplace_links (id, product_id, channel, destination_url, is_active) VALUES (?, ?, 'shopee', ?, 1)`
          )
          .run(randomUUID(), id, d.marketplaceShopee);
      }
      if (d.marketplaceTokopedia) {
        await db
          .prepare(
            `INSERT INTO marketplace_links (id, product_id, channel, destination_url, is_active) VALUES (?, ?, 'tokopedia', ?, 1)`
          )
          .run(randomUUID(), id, d.marketplaceTokopedia);
      }
    }

    if (d.mediaUrls && d.mediaUrls.length > 0) {
      await db.prepare(`DELETE FROM product_media WHERE product_id=?`).run(id);
      const ins = db.prepare(
        `INSERT INTO product_media (id, product_id, url, alt_text, sort_order) VALUES (?, ?, ?, ?, ?)`
      );
      for (let i = 0; i < d.mediaUrls.length; i++) {
        await ins.run(randomUUID(), id, d.mediaUrls[i], d.titleId, i);
      }
    }

    await db
      .prepare(
        `INSERT INTO product_revisions (id, product_id, submitted_by, revision_no, status, content_snapshot_json, reviewed_at)
         VALUES (?, ?, ?, ?, 'approved', ?, CURRENT_TIMESTAMP)`
      )
      .run(revisionId, id, user.id, revNo, JSON.stringify(d));

    await audit(user.id, 'product.updated_direct', 'product', id, { revisionId, revisionNo: revNo });
    revalidatePublicCatalog();
    return NextResponse.json({ ok: true, productId: id, revisionId, status: 'published' });
  } catch (e: any) {
    return NextResponse.json({ error: e?.issues?.[0]?.message || 'Gagal memperbarui produk.' }, { status: 400 });
  }
}

/**
 * DELETE /api/products/[id]
 * Deletes a product listing. Sellers may only delete their own listings;
 * Admin / Super Admin may delete any listing.
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(['seller', 'admin', 'super_admin']);
  if (!user) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });

  try {
    const { id } = await params;
    const db = getDb();
    const row = (await db
      .prepare(
        `SELECT p.id, p.title_id, p.created_by, p.partner_group_id, c.slug AS category_slug
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.id=?`
      )
      .get(id)) as
      | { id: string; title_id: string; created_by: string; partner_group_id: string; category_slug: string }
      | undefined;

    if (!row) return NextResponse.json({ error: 'Produk tidak ditemukan.' }, { status: 404 });

    if (!isSellerLivestockCategory(row.category_slug) && user.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Hanya Super Admin yang dapat menghapus produk non-sapi (Pakan, Inseminator, Tali Medis).' },
        { status: 403 }
      );
    }

    const isAdmin = user.role === 'admin' || user.role === 'super_admin';
    if (!isAdmin && (row.created_by !== user.id || row.partner_group_id !== user.partnerGroupId)) {
      return NextResponse.json({ error: 'Anda tidak memiliki izin menghapus produk ini.' }, { status: 403 });
    }

    await db.transaction(async (tx) => {
      await tx.prepare(`DELETE FROM product_media WHERE product_id=?`).run(id);
      await tx.prepare(`DELETE FROM marketplace_links WHERE product_id=?`).run(id);
      await tx.prepare(`DELETE FROM product_revisions WHERE product_id=?`).run(id);
      await tx.prepare(`DELETE FROM products WHERE id=?`).run(id);
    });

    await audit(user.id, 'product.deleted', 'product', id, { title: row.title_id });
    revalidatePublicCatalog();
    return NextResponse.json({ ok: true, id });
  } catch {
    return NextResponse.json({ error: 'Gagal menghapus produk.' }, { status: 500 });
  }
}
