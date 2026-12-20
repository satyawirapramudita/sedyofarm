import { redirect } from 'next/navigation';
import Link from 'next/link';
import DashboardShell from '@/components/dashboard-shell';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { Plus, PlusCircle, PackageCheck, UserRound } from 'lucide-react';
import { formatCurrency } from '@/lib/utils';

export const dynamic = 'force-dynamic';

/**
 * Seller Dashboard — matches Figma M4 (Mobile) & D4 (Desktop).
 * - Mobile (< lg): Compact greeting, 2-line partner banner, full-width pill CTA
 *   ("+ Tambah Listing Ternak Baru"), 3 centered KPI tiles (Terbit/Tersedia/Terjual),
 *   and clean stacked livestock cards.
 * - Desktop (>= lg): Full dashboard with header CTA, KPI cards, table, and shortcut tiles.
 */
export default async function SellerDashboard() {
  const user = await getSession();
  if (!user) redirect('/auth/login');
  if (!['seller', 'admin', 'super_admin'].includes(user.role)) redirect('/seller/pending');

  const db = getDb();
  const [availRow, soldRow, totalRow, recent, group] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS n FROM products WHERE created_by=? AND availability_status='available'`).get(user.id) as Promise<any>,
    db.prepare(`SELECT COUNT(*) AS n FROM products WHERE created_by=? AND availability_status='sold'`).get(user.id) as Promise<any>,
    db.prepare(`SELECT COUNT(*) AS n FROM products WHERE created_by=?`).get(user.id) as Promise<any>,
    db
      .prepare(
        `SELECT p.id, p.title_id, p.cattle_code, p.age_months, p.sex, p.body_weight_kg,
                p.availability_status, p.price_amount_idr, p.updated_at, c.name_id AS category
         FROM products p
         JOIN categories c ON c.id=p.category_id
         WHERE p.created_by=?
         ORDER BY p.updated_at DESC
         LIMIT 5`
      )
      .all(user.id) as Promise<any[]>,
    db.prepare(`SELECT name_id, location FROM partner_groups WHERE id=?`).get(user.partnerGroupId || '') as Promise<any>,
  ]);
  const availableCount = Number(availRow?.n || 0);
  const soldCount = Number(soldRow?.n || 0);
  const totalCount = Number(totalRow?.n || 0);

  const firstName = user.displayName.split(' ')[0];
  const shortGroupName = (group?.name_id || 'Mitra Banyurejo').replace(/^Kelompok Ternak\s+/i, '');

  return (
    <DashboardShell user={user} active="/seller/dashboard">
      {/* HEADER */}
      <div className="flex flex-wrap justify-between items-start gap-4">
        <div>
          <div className="hidden lg:block eyebrow">PORTAL PENJUAL</div>
          <h1 className="h1 text-forest-900 lg:mt-2 text-2xl sm:text-3xl">
            Halo, {firstName} <span className="lg:hidden">👋</span>
          </h1>
          <p className="hidden lg:block text-sm text-muted mt-1.5">
            Kelola listing Pedet, Pejantan, dan Indukan yang langsung tayang di katalog publik.
          </p>
        </div>
        <Link href="/seller/products/new" className="hidden lg:inline-flex btn btn-primary">
          <PlusCircle size={17} /> Tambah Ternak
        </Link>
      </div>

      {/* PARTNER NOTICE BANNER (Compact 2-line on Mobile M4, detailed on Desktop) */}
      <div className="notice notice-green mt-3.5 lg:mt-6 !py-3 !px-4">
        <div className="lg:hidden">
          <div className="text-xs font-extrabold text-forest-900">
            Pedet, Pejantan &amp; Indukan • {shortGroupName}
          </div>
          <div className="text-[11px] text-forest-800/80 mt-0.5">
            Pakan, Tali Medis, &amp; Alat Bantu dikelola eksklusif oleh Admin.
          </div>
        </div>
        <div className="hidden lg:block">
          <b>Kelompok mitra:</b> {group?.name_id || 'Belum ditetapkan'}
          {group?.location ? ` (${group.location})` : ''} • Pengajuan dan perubahan listing{' '}
          <b>Pedet, Pejantan, dan Indukan</b> langsung tayang di katalog publik tanpa menunggu persetujuan admin.
        </div>
      </div>

      {/* MOBILE FULL-WIDTH PILL CTA (1:1 FIGMA M4) */}
      <div className="mt-4 lg:hidden">
        <Link
          href="/seller/products/new"
          className="btn btn-primary w-full !rounded-full !py-3.5 text-sm font-extrabold shadow-sm"
        >
          <Plus size={18} strokeWidth={2.5} /> Tambah Listing Ternak Baru
        </Link>
      </div>

      {/* 3 KPI TILES (Centered compact on Mobile M4, detailed on Desktop) */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4 mt-4 lg:mt-6">
        <div className="kpi text-center lg:text-left !p-3.5 lg:!p-5">
          <div className="hidden lg:block text-xs text-muted">Total Listing</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-forest-900 lg:mt-1.5">{totalCount}</div>
          <div className="text-[11px] font-semibold text-muted mt-0.5 lg:mt-1">
            <span className="lg:hidden">Terbit</span>
            <span className="hidden lg:inline">Semua kategori sapi</span>
          </div>
        </div>
        <div className="kpi text-center lg:text-left !p-3.5 lg:!p-5">
          <div className="hidden lg:block text-xs text-muted">Ternak Tersedia</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-forest-900 lg:mt-1.5">{availableCount}</div>
          <div className="text-[11px] font-semibold text-muted mt-0.5 lg:mt-1">
            <span className="lg:hidden">Tersedia</span>
            <span className="hidden lg:inline">Tayang di katalog</span>
          </div>
        </div>
        <div className="kpi text-center lg:text-left !p-3.5 lg:!p-5">
          <div className="hidden lg:block text-xs text-muted">Ternak Terjual</div>
          <div className="text-2xl sm:text-3xl font-extrabold text-forest-900 lg:mt-1.5">{soldCount}</div>
          <div className="text-[11px] font-semibold text-muted mt-0.5 lg:mt-1">
            <span className="lg:hidden">Terjual</span>
            <span className="hidden lg:inline">Ditandai terjual</span>
          </div>
        </div>
      </div>

      {/* TERNAK TERBARU */}
      <div className="mt-6 lg:mt-8">
        <div className="flex justify-between items-center mb-3 lg:mb-4">
          <h2 className="font-extrabold text-base lg:h3 text-forest-900">Ternak Terbaru</h2>
          <Link href="/seller/products" className="text-xs lg:text-sm font-extrabold text-forest-700">
            <span className="lg:hidden">Lihat semua →</span>
            <span className="hidden lg:inline">Lihat semua ternak →</span>
          </Link>
        </div>

        {/* MOBILE STACKED CARDS (1:1 FIGMA M4) */}
        <div className="space-y-3 md:hidden">
          {recent.map((r: any) => {
            const isSold = r.availability_status === 'sold';
            const specs = [
              r.age_months != null ? `${r.age_months} bln` : null,
              r.sex || null,
              r.body_weight_kg != null ? `${r.body_weight_kg} kg` : null,
            ]
              .filter(Boolean)
              .join(' • ');

            return (
              <Link
                key={r.id}
                href={`/seller/products/${r.id}/edit`}
                className="card p-4 flex items-center justify-between gap-3 active:scale-[0.99] transition"
              >
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-forest-900 truncate">
                    {r.cattle_code || r.title_id}
                  </div>
                  <div className="text-[11px] text-muted mt-0.5 truncate">
                    {specs || r.category}
                  </div>
                  <div className="font-extrabold text-xs text-ink mt-2">
                    {r.price_amount_idr ? formatCurrency(r.price_amount_idr, 'id') : 'Hubungi untuk harga'}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <span className="pill pill-green !text-[10px] !px-2.5 !py-1">Tayang</span>
                  <span className={`pill !text-[10px] !px-2.5 !py-1 ${isSold ? 'pill-gray' : 'pill-green'}`}>
                    {isSold ? 'Terjual' : 'Tersedia'}
                  </span>
                </div>
              </Link>
            );
          })}
          {!recent.length && (
            <div className="empty text-sm">
              Belum ada ternak. Mulai dengan menambahkan listing pertamamu.
            </div>
          )}
        </div>

        {/* DESKTOP TABLE */}
        <div className="hidden md:block table-wrap">
          <table>
            <thead>
              <tr>
                <th>Identitas Ternak</th>
                <th>Kategori</th>
                <th>Harga</th>
                <th>Status</th>
                <th>Diperbarui</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((r: any) => (
                <tr key={r.id}>
                  <td className="font-extrabold text-forest-900">{r.title_id}</td>
                  <td>{r.category}</td>
                  <td>{r.price_amount_idr ? formatCurrency(r.price_amount_idr, 'id') : 'Hubungi untuk harga'}</td>
                  <td>
                    <span className={`pill ${r.availability_status === 'sold' ? 'pill-gray' : 'pill-green'}`}>
                      {r.availability_status === 'sold' ? 'Terjual' : 'Tersedia'}
                    </span>
                  </td>
                  <td>{new Date(r.updated_at).toLocaleDateString('id-ID')}</td>
                </tr>
              ))}
              {!recent.length && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted">
                    Belum ada ternak. Mulai dengan menambahkan listing pertamamu.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DESKTOP SHORTCUT CARDS */}
      <div className="hidden lg:grid sm:grid-cols-2 gap-4 mt-7">
        <Link href="/seller/products/new" className="surface p-5 flex gap-3.5 items-center hover:bg-ivory">
          <div className="icon-tile">
            <PackageCheck size={20} />
          </div>
          <div>
            <div className="font-extrabold text-forest-900">Tambah Ternak Baru</div>
            <p className="text-xs text-muted">Input Pedet, Pejantan, atau Indukan dalam 3 langkah mudah.</p>
          </div>
        </Link>
        <Link href="/seller/profile" className="surface p-5 flex gap-3.5 items-center hover:bg-ivory">
          <div className="icon-tile">
            <UserRound size={20} />
          </div>
          <div>
            <div className="font-extrabold text-forest-900">Profil &amp; Kontak WhatsApp</div>
            <p className="text-xs text-muted">Perubahan profil otomatis tersinkron ke seluruh listing Anda.</p>
          </div>
        </Link>
      </div>
    </DashboardShell>
  );
}
