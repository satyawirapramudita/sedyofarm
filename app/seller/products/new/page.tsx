import { redirect } from 'next/navigation';
import DashboardShell from '@/components/dashboard-shell';
import { getSession } from '@/lib/auth';
import { getDb } from '@/lib/db';
import NewProductForm from '@/components/new-product-form';

export const dynamic = 'force-dynamic';

export default async function NewProduct() {
  const user = await getSession();
  if (!user) redirect('/auth/login');
  if (!['seller', 'admin', 'super_admin'].includes(user.role)) redirect('/seller/pending');

  const isAdmin = user.role === 'admin' || user.role === 'super_admin';
  if (!isAdmin && !user.partnerGroupId) redirect('/seller/profile');

  const sellerRow = (await getDb()
    .prepare(`SELECT display_name, whatsapp_number FROM users WHERE id=?`)
    .get(user.id)) as { display_name?: string; whatsapp_number?: string | null } | undefined;

  return (
    <DashboardShell
      mode={isAdmin ? 'admin' : 'seller'}
      user={user}
      active={isAdmin ? '/admin/reviews' : '/seller/products/new'}
    >
      <div className="mb-6">
        <div className="eyebrow">{isAdmin ? 'ADMIN PORTAL • TERNAK SAPI' : 'PORTAL PENJUAL'}</div>
        <h1 className="h1 text-forest-900 mt-1.5">Tambah Ternak Sapi</h1>
        <p className="text-sm text-muted mt-1.5">
          {isAdmin
            ? 'Bantu peternak menambahkan listing Pedet, Pejantan, atau Indukan dalam 3 langkah mudah.'
            : 'Listing Pedet, Pejantan, dan Indukan langsung tayang di katalog publik Banyurejo.'}
        </p>
      </div>
      <NewProductForm
        groupId={user.partnerGroupId || 'group-sedyo-makmur'}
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
