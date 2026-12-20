import { redirect } from 'next/navigation';
import Link from 'next/link';
import DashboardShell from '@/components/dashboard-shell';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { Users, PackageCheck, Newspaper, MousePointerClick, FileText } from 'lucide-react';

export const dynamic = 'force-dynamic';

/**
 * Admin / Super Admin Dashboard — matches Figma A2 (Mobile) & DA2 (Desktop).
 * Replaces obsolete pending-approval & moderation metrics with live platform KPIs.
 */
export default async function AdminDashboard() {
  const user = await getSession();
  if (!user) redirect('/auth/login');
  if (!['admin', 'super_admin'].includes(user.role)) redirect('/seller/dashboard');

  const db = getDb();
  const count = async (sql: string) => Number(((await db.prepare(sql).get()) as any)?.n || 0);

  const [activeSellers, publishedProducts, publishedActivities, clicks, views] = await Promise.all([
    count(`SELECT COUNT(*) AS n FROM users WHERE role='seller' AND account_status='active'`),
    count(`SELECT COUNT(*) AS n FROM products WHERE moderation_status='published' AND public_visibility=1`),
    count(`SELECT COUNT(*) AS n FROM activities WHERE is_published=1`),
    count(`SELECT COUNT(*) AS n FROM outbound_click_events`),
    count(`SELECT COUNT(*) AS n FROM page_view_events`),
  ]);
  const isSuperAdmin = user.role === 'super_admin';

  return (
    <DashboardShell mode="admin" user={user} active="/admin/dashboard">
      <div className="eyebrow">{isSuperAdmin ? 'SUPER ADMIN PORTAL' : 'ADMIN PORTAL'}</div>
      <h1 className="h1 text-forest-900 mt-2">Ringkasan Admin</h1>
      <p className="text-sm text-muted mt-1.5">
        Pantau katalog produk publik, akun peternak aktif, dan interaksi pengunjung sedyofarm.
      </p>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mt-7">
        <div className="kpi">
          <Users className="text-forest-700" size={20} />
          <div className="text-xs text-muted mt-3">Penjual Aktif</div>
          <div className="text-3xl font-extrabold text-forest-900 mt-1">{activeSellers}</div>
        </div>
        <div className="kpi">
          <PackageCheck className="text-forest-700" size={20} />
          <div className="text-xs text-muted mt-3">Produk Tayang</div>
          <div className="text-3xl font-extrabold text-forest-900 mt-1">{publishedProducts}</div>
        </div>
        <div className="kpi">
          <Newspaper className="text-forest-700" size={20} />
          <div className="text-xs text-muted mt-3">Artikel Kegiatan</div>
          <div className="text-3xl font-extrabold text-forest-900 mt-1">{publishedActivities}</div>
        </div>
        <div className="kpi">
          <MousePointerClick className="text-forest-700" size={20} />
          <div className="text-xs text-muted mt-3">Klik WA / Marketplace</div>
          <div className="text-3xl font-extrabold text-forest-900 mt-1">{clicks}</div>
          <div className="text-[11px] text-muted mt-0.5">Kunjungan halaman: {views}</div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4 mt-7">
        <Link href="/admin/reviews" className="card p-6 hover:bg-ivory">
          <div className="font-extrabold text-forest-900">Kelola Produk (Non-Sapi &amp; Sapi)</div>
          <p className="text-sm text-muted mt-2">
            Tambah/edit Complete Feed, Inseminator, Tali Medis, serta bantu peternak mengelola listing sapi.
          </p>
          <div className="text-forest-700 font-extrabold text-sm mt-4">Buka Kelola Produk →</div>
        </Link>

        <Link href="/admin/sellers" className="card p-6 hover:bg-ivory">
          <div className="font-extrabold text-forest-900">Kelola Akun Penjual</div>
          <p className="text-sm text-muted mt-2">
            Cari nama penjual, tambah akun baru, edit data &amp; kelompok ternak, atau tangguhkan akun.
          </p>
          <div className="text-forest-700 font-extrabold text-sm mt-4">Buka Kelola Penjual →</div>
        </Link>

        {isSuperAdmin && (
          <>
            <Link href="/admin/activities" className="card p-6 hover:bg-ivory border-emerald-200">
              <div className="flex items-center gap-2 font-extrabold text-forest-900">
                <Newspaper size={17} /> Kelola Kegiatan (Super Admin)
              </div>
              <p className="text-sm text-muted mt-2">
                Tambah, edit, publikasikan, dan hapus artikel dokumentasi kegiatan Aksara FKH UGM.
              </p>
              <div className="text-forest-700 font-extrabold text-sm mt-4">Buka Kelola Kegiatan →</div>
            </Link>

            <Link href="/admin/cms" className="card p-6 hover:bg-ivory border-emerald-200">
              <div className="flex items-center gap-2 font-extrabold text-forest-900">
                <FileText size={17} /> CMS Visibilitas &amp; Status Paten (Super Admin)
              </div>
              <p className="text-sm text-muted mt-2">
                Atur tampil/sembunyi 6 halaman publik serta status komersialisasi produk paten.
              </p>
              <div className="text-forest-700 font-extrabold text-sm mt-4">Buka CMS Visibilitas →</div>
            </Link>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
