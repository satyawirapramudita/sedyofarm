import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { requireRole } from '@/lib/auth';
import { getDb, audit } from '@/lib/db';
import { slugify } from '@/lib/utils';
import { activitySchema } from '@/lib/activity-schema';

/**
 * GET /api/admin/activities
 * Super Admin only: returns all activities (published & draft) and partner groups.
 */
export async function GET() {
  const user = await requireRole(['super_admin']);
  if (!user) {
    return NextResponse.json({ error: 'Akses ditolak. Fitur ini khusus Super Admin.' }, { status: 403 });
  }

  try {
    const db = getDb();
    const [activities, groups] = await Promise.all([
      db
        .prepare(
          `SELECT a.*, g.name_id AS group_name
           FROM activities a
           LEFT JOIN partner_groups g ON g.id = a.partner_group_id
           ORDER BY COALESCE(a.event_date, a.created_at::text) DESC, a.created_at DESC`
        )
        .all(),
      db.prepare(`SELECT id, name_id FROM partner_groups ORDER BY name_id ASC`).all(),
    ]);
    return NextResponse.json({ activities, groups });
  } catch (err) {
    console.error('[GET /api/admin/activities] Failed to load activities:', err);
    return NextResponse.json({ error: 'Gagal memuat data artikel kegiatan.' }, { status: 500 });
  }
}

/**
 * POST /api/admin/activities
 * Super Admin only: creates a new activity article for the Kegiatan page.
 */
export async function POST(req: NextRequest) {
  const user = await requireRole(['super_admin']);
  if (!user) {
    return NextResponse.json({ error: 'Akses ditolak. Hanya Super Admin yang dapat menambah artikel kegiatan.' }, { status: 403 });
  }

  try {
    const d = activitySchema.parse(await req.json());
    const db = getDb();

    if (d.partnerGroupId) {
      const grp = await db.prepare(`SELECT id FROM partner_groups WHERE id=?`).get(d.partnerGroupId);
      if (!grp) {
        return NextResponse.json({ error: 'Kelompok mitra tidak ditemukan.' }, { status: 400 });
      }
    }

    const id = randomUUID();
    const slug = `${slugify(d.titleId)}-${id.slice(0, 6)}`;

    await db
      .prepare(
        `INSERT INTO activities (
          id, partner_group_id, slug, title_id, title_en,
          summary_id, summary_en, body_id, image_url, image_caption, gallery_urls_json, event_date, is_published
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        d.partnerGroupId || null,
        slug,
        d.titleId,
        d.titleEn || '',
        d.summaryId,
        d.summaryEn || '',
        d.bodyId || '',
        d.imageUrl || null,
        d.imageCaption || '',
        JSON.stringify(d.galleryUrls || []),
        d.eventDate || null,
        d.isPublished ? 1 : 0
      );

    await audit(user.id, 'activity.created', 'activity', id, { slug, isPublished: d.isPublished });
    return NextResponse.json({ ok: true, id, slug }, { status: 201 });
  } catch (err: any) {
    if (err?.issues?.[0]?.message) {
      return NextResponse.json({ error: err.issues[0].message }, { status: 400 });
    }
    console.error('[POST /api/admin/activities] Failed to create activity:', err);
    return NextResponse.json({ error: 'Gagal menambah artikel kegiatan.' }, { status: 500 });
  }
}
