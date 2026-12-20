import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireRole } from '@/lib/auth';
import { getDb, audit } from '@/lib/db';
import { activitySchema } from '@/lib/activity-schema';
import { revalidatePublicActivities } from '@/lib/revalidate';

const visibilitySchema = z.object({
  isPublished: z.boolean(),
});

/**
 * PUT /api/admin/activities/[id]
 * Super Admin only: updates an existing activity article.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(['super_admin']);
  if (!user) {
    return NextResponse.json({ error: 'Akses ditolak. Hanya Super Admin yang dapat mengedit artikel kegiatan.' }, { status: 403 });
  }

  try {
    const { id } = await params;
    const d = activitySchema.parse(await req.json());
    const db = getDb();

    const existing = await db.prepare(`SELECT id FROM activities WHERE id=?`).get(id);
    if (!existing) {
      return NextResponse.json({ error: 'Artikel kegiatan tidak ditemukan.' }, { status: 404 });
    }

    if (d.partnerGroupId) {
      const grp = await db.prepare(`SELECT id FROM partner_groups WHERE id=?`).get(d.partnerGroupId);
      if (!grp) {
        return NextResponse.json({ error: 'Kelompok mitra tidak ditemukan.' }, { status: 400 });
      }
    }

    await db
      .prepare(
        `UPDATE activities
         SET partner_group_id = ?,
             title_id = ?,
             title_en = ?,
             summary_id = ?,
             summary_en = ?,
             body_id = ?,
             image_url = ?,
             image_caption = ?,
             gallery_urls_json = ?,
             event_date = ?,
             is_published = ?
         WHERE id = ?`
      )
      .run(
        d.partnerGroupId || null,
        d.titleId,
        d.titleEn || '',
        d.summaryId,
        d.summaryEn || '',
        d.bodyId || '',
        d.imageUrl || null,
        d.imageCaption || '',
        JSON.stringify(d.galleryUrls || []),
        d.eventDate || null,
        d.isPublished ? 1 : 0,
        id
      );

    await audit(user.id, 'activity.updated', 'activity', id, { titleId: d.titleId, isPublished: d.isPublished });
    revalidatePublicActivities();
    return NextResponse.json({ ok: true, id });
  } catch (err: any) {
    if (err?.issues?.[0]?.message) {
      return NextResponse.json({ error: err.issues[0].message }, { status: 400 });
    }
    console.error('[PUT /api/admin/activities/[id]] Failed to update activity:', err);
    return NextResponse.json({ error: 'Gagal memperbarui artikel kegiatan.' }, { status: 500 });
  }
}

/**
 * PATCH /api/admin/activities/[id]
 * Super Admin only: toggles article public visibility (is_published: 1 = shown, 0 = hidden).
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(['super_admin']);
  if (!user) {
    return NextResponse.json(
      { error: 'Akses ditolak. Hanya Super Admin yang dapat mengubah visibilitas artikel.' },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;
    const { isPublished } = visibilitySchema.parse(await req.json());
    const db = getDb();

    const existing = (await db.prepare(`SELECT id, title_id FROM activities WHERE id=?`).get(id)) as
      | { id: string; title_id: string }
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'Artikel kegiatan tidak ditemukan.' }, { status: 404 });
    }

    const nextVal = isPublished ? 1 : 0;
    await db.prepare(`UPDATE activities SET is_published = ? WHERE id = ?`).run(nextVal, id);
    await audit(user.id, isPublished ? 'activity.shown' : 'activity.hidden', 'activity', id, {
      titleId: existing.title_id,
      isPublished,
    });
    revalidatePublicActivities();

    return NextResponse.json({ ok: true, id, is_published: nextVal });
  } catch (err: any) {
    if (err?.issues?.[0]?.message) {
      return NextResponse.json({ error: err.issues[0].message }, { status: 400 });
    }
    console.error('[PATCH /api/admin/activities/[id]] Failed to toggle visibility:', err);
    return NextResponse.json({ error: 'Gagal mengubah visibilitas artikel.' }, { status: 500 });
  }
}

/**
 * DELETE /api/admin/activities/[id]
 * Super Admin only: deletes an activity article permanently.
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(['super_admin']);
  if (!user) {
    return NextResponse.json({ error: 'Akses ditolak. Hanya Super Admin yang dapat menghapus artikel kegiatan.' }, { status: 403 });
  }

  try {
    const { id } = await params;
    const db = getDb();

    const existing = (await db.prepare(`SELECT id, title_id FROM activities WHERE id=?`).get(id)) as
      | { id: string; title_id: string }
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'Artikel kegiatan tidak ditemukan.' }, { status: 404 });
    }

    await db.prepare(`DELETE FROM activities WHERE id=?`).run(id);
    await audit(user.id, 'activity.deleted', 'activity', id, { titleId: existing.title_id });
    revalidatePublicActivities();
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    console.error('[DELETE /api/admin/activities/[id]] Failed to delete activity:', err);
    return NextResponse.json({ error: 'Gagal menghapus artikel kegiatan.' }, { status: 500 });
  }
}
