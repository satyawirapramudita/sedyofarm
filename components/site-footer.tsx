import Link from 'next/link';
import { MapPin, ArrowUpRight } from 'lucide-react';
import { getPublicPageVisibility } from '@/lib/queries';

/**
 * Greenfield Public Site Footer — 1:1 with Figma SiteFooter (101:36) & Mobile Footer.
 * Respects Super Admin CMS visibility for Kolaborator and Kegiatan links.
 */
export default async function SiteFooter({ locale = 'id' }: { locale?: string }) {
  const visibility = await getPublicPageVisibility();
  return (
    <footer className="bg-forest-900 text-white pt-14 pb-8 border-t border-forest-800">
      <div className="container-page">
        <div className="grid md:grid-cols-12 gap-10 pb-10 border-b border-white/10">
          <div className="md:col-span-5 space-y-3">
            <div className="font-extrabold text-lg text-white">sedyofarm</div>
            <p className="text-sm text-white/75 leading-relaxed max-w-md">
              Etalase informasi program, kolaborator peternak Sedyo Makmur (Nglengsi Wetan) &amp; Sedyo Manunggal
              (Nglengsi Kulon), produk unggulan, serta dokumentasi kegiatan Aksara Peduli FKH UGM.
            </p>
            <div className="inline-flex items-center gap-1.5 text-xs text-harvest font-semibold pt-1">
              <MapPin size={14} /> Kalurahan Banyurejo, Kapanewon Tempel, Sleman, Yogyakarta
            </div>
          </div>

          <div className="md:col-span-3 space-y-3">
            <div className="text-[11px] font-extrabold tracking-widest uppercase text-harvest">Jelajahi</div>
            <ul className="space-y-2 text-sm text-white/80">
              <li><Link href="/id" className="hover:text-white">Home</Link></li>
              {visibility.partners && (
                <li><Link href="/id/partners" className="hover:text-white">Kolaborator</Link></li>
              )}
              {visibility.activities && (
                <li><Link href="/id/activities" className="hover:text-white">Kegiatan</Link></li>
              )}
              <li><Link href="/id/products" className="hover:text-white">Produk</Link></li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <div className="text-[11px] font-extrabold tracking-widest uppercase text-harvest">
              Transparansi Transaksi
            </div>
            <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
              Website ini tidak memproses pembayaran atau pengiriman. Pembelian dilanjutkan langsung dengan peternak
              melalui WhatsApp atau tautan marketplace resmi.
            </p>
            <div className="flex flex-wrap gap-4 pt-1 text-xs font-bold">
              <Link href="/id/privacy" className="inline-flex items-center gap-1 text-white/80 hover:underline">
                Pemberitahuan Privasi <ArrowUpRight size={13} />
              </Link>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-white/60">
          <span>© 2026 sedyofarm • Aksara Peduli FKH UGM</span>
          <span>Bahasa Indonesia</span>
        </div>
      </div>
    </footer>
  );
}
