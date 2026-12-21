import { redirect } from 'next/navigation';
import DashboardShell from '@/components/dashboard-shell';
import { getSession } from '@/lib/auth';
import AdminReviewsClient from '@/components/admin-reviews-client';

export const dynamic = 'force-dynamic';

export default async function AdminProductsPage() {
  const u = await getSession();
  if (!u) redirect('/auth/login');
  if (!['admin', 'super_admin'].includes(u.role)) redirect('/seller/dashboard');

  return (
    <DashboardShell mode="admin" user={u} active="/admin/reviews">
      <AdminReviewsClient userRole={u.role} />
    </DashboardShell>
  );
}
