import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import NavigationProgress from '@/components/ui/navigation-progress';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'sedyofarm | Aksara Peduli FKH UGM',
  description:
    'Etalase riset, profil kelompok ternak Sedyo Makmur & Sedyo Manunggal, dokumentasi kegiatan, dan katalog produk dari Kalurahan Banyurejo, Sleman.',
  applicationName: 'sedyofarm',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={plusJakarta.variable}>
      <body className="min-h-screen bg-ivory text-ink font-sans">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
