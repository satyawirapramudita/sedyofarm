import { redirect } from 'next/navigation';
import DashboardShell from '@/components/dashboard-shell';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import SellerProductsClient from '@/components/seller-products-client';

export const dynamic = 'force-dynamic';

export default async function SellerProducts() {
  const user = await getSession();
  if (!user) redirect('/auth/login');
  if (!['seller', 'admin', 'super_admin'].includes(user.role)) redirect('/seller/pending');

  const rows = (await getDb()
    .prepare(
      `SELECT p.*, c.name_id AS category_name,
              (SELECT url FROM product_media m WHERE m.product_id=p.id ORDER BY sort_order LIMIT 1) AS image_url
       FROM products p
       JOIN categories c ON c.id=p.category_id
       WHERE p.created_by=?
       ORDER BY p.created_at DESC`
    )
    .all(user.id)) as any[];

  return (
    <DashboardShell user={user} active="/seller/products">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">PORTAL PENJUAL</div>
          <h1 className="h1 text-forest-900 mt-2">Daftar Ternak Saya</h1>
          <p className="text-sm text-muted mt-2">
            Kelola Pedet, Pejantan, dan Indukan yang tayang langsung di katalog publik Banyurejo.
          </p>
        </div>
        <a href="/seller/products/new" className="btn btn-primary">
          + Tambah Ternak
        </a>
      </div>
      <div className="mt-7">
        <SellerProductsClient products={rows} />
      </div>
    </DashboardShell>
  );
}
