import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import AutoPageView from '@/components/auto-page-view';
import { PublicVisibilityProvider } from '@/components/public-visibility-context';
import { getPublicPageVisibility } from '@/lib/queries';

export const revalidate = 60;

/**
 * Locale layout — this project is strictly Bahasa Indonesia only (/id).
 * Injects live Super Admin CMS visibility for the 4 main public pages
 * (Home, Kolaborator, Kegiatan, Produk) into all public client headers.
 */
export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (locale !== 'id') {
    redirect('/id');
  }
  const visibility = await getPublicPageVisibility();
  return (
    <PublicVisibilityProvider value={visibility}>
      <AutoPageView />
      {children}
    </PublicVisibilityProvider>
  );
}
