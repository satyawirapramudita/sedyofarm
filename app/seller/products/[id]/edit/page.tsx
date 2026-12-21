import { redirect, notFound } from 'next/navigation';
import DashboardShell from '@/components/dashboard-shell';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { isSellerLivestockCategory } from '@/lib/utils';
import NewProductForm from '@/components/new-product-form';

export const dynamic = 'force-dynamic';

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSession();
  if (!user) redirect('/auth/login');
  if (!['seller', 'admin', 'super_admin'].includes(user.role)) redirect('/seller/dashboard');

  const isAdmin = user.role === 'admin' || user.role === 'super_admin';
  if (!isAdmin && !user.partnerGroupId) redirect('/seller/dashboard');

  const { id } = await params;
  const db = getDb();
  const p = (await db
    .prepare(
      `SELECT p.*, c.slug AS category_slug,
              o.display_name AS owner_name, o.whatsapp_number AS owner_whatsapp,
              o.consent_status AS owner_consent, o.contact_seller_id
       FROM products p
       JOIN categories c ON c.id=p.category_id
       LEFT JOIN owner_profiles o ON o.id=p.owner_profile_id
       WHERE p.id=?`
    )
    .get(id)) as any;

  if (!p) notFound();
  if (!isSellerLivestockCategory(p.category_slug) && user.role !== 'super_admin') notFound();
  if (!isAdmin && (p.created_by !== user.id || p.partner_group_id !== user.partnerGroupId)) notFound();

  const [media, links, sellerRow] = await Promise.all([
    db.prepare(`SELECT url FROM product_media WHERE product_id=? ORDER BY sort_order`).all(id) as Promise<any[]>,
    db.prepare(`SELECT channel, destination_url FROM marketplace_links WHERE product_id=? AND is_active=1`).all(id) as Promise<any[]>,
    db.prepare(`SELECT display_name, whatsapp_number FROM users WHERE id=?`).get(user.id) as Promise<{ display_name?: string; whatsapp_number?: string | null } | undefined>,
  ]);

  const product = {
    ...p,
    media,
    shopee_url: links.find((x) => x.channel === 'shopee')?.destination_url || '',
    tokopedia_url: links.find((x) => x.channel === 'tokopedia')?.destination_url || '',
  };

  return (
    <DashboardShell
      mode={isAdmin ? 'admin' : 'seller'}
      user={user}
      active={isAdmin ? '/admin/reviews' : '/seller/products'}
    >
      <div className="mb-6">
        <div className="eyebrow">{isAdmin ? 'ADMIN PORTAL • TERNAK SAPI' : 'PORTAL PENJUAL'}</div>
        <h1 className="h1 text-forest-900 mt-1.5">Edit Ternak Sapi</h1>
        <p className="text-sm text-muted mt-1.5">
          Perubahan data Pedet, Pejantan, dan Indukan langsung diperbarui di katalog publik.
        </p>
      </div>
      <NewProductForm
        groupId={p.partner_group_id || user.partnerGroupId || 'group-sedyo-makmur'}
        product={product}
        currentSeller={{
          id: user.id,
          displayName: sellerRow?.display_name || user.displayName,
          whatsappNumber: sellerRow?.whatsapp_number || '',
          role: user.role,
        }}
      />
    </DashboardShell>
  );
}
