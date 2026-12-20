'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Menu, X, ArrowUpRight, Sprout } from 'lucide-react';
import { usePublicVisibility } from '@/components/public-visibility-context';

const NAV_ITEMS = [
  { slug: '', label: 'Home', desc: 'Profil Aksara Peduli, Tujuan & SDGs' },
  { slug: 'partners', label: 'Kolaborator', desc: 'Sedyo Makmur & Sedyo Manunggal' },
  { slug: 'activities', label: 'Kegiatan', desc: 'Dokumentasi Kegiatan Lapangan' },
  { slug: 'products', label: 'Produk', desc: 'Pakan, Inseminator, Tali Medis & Ternak' },
] as const;

/**
 * Greenfield Public Site Header — 1:1 with Figma SiteHeader (101:3) & MP_Menu (182:556).
 * - Bahasa Indonesia only (/id)
 * - No search icon button on top right
 * - Mobile drawer with 4 main menus + Jelajahi Katalog Produk CTA
 */
export default function SiteHeader({ locale = 'id' }: { locale?: string }) {
  const pathname = usePathname();
  const visibility = usePublicVisibility();
  const [open, setOpen] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.slug === 'partners') return visibility.partners;
    if (item.slug === 'activities') return visibility.activities;
    return true;
  });

  useEffect(() => {
    setPendingPath(null);
  }, [pathname]);

  const effectivePath = pendingPath ?? pathname ?? '/id';
  const href = (slug: string) => `/id${slug ? `/${slug}` : ''}`;
  const isActive = (slug: string) => {
    const target = href(slug);
    if (!slug) return effectivePath === '/id' || effectivePath === '/';
    return effectivePath.startsWith(target);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-line">
      <div className="container-page h-[64px] lg:h-[76px] flex items-center justify-between gap-4">
        <Link
          href="/id"
          onClick={() => setPendingPath('/id')}
          className="flex items-center gap-3 shrink-0 min-w-0"
        >
          <div className="w-9 h-9 lg:w-10 lg:h-10 rounded-xl bg-forest-800 text-harvest grid place-items-center shrink-0">
            <Sprout size={20} />
          </div>
          <div className="leading-tight min-w-0">
            <div className="font-extrabold text-[14px] lg:text-[15px] text-forest-900 truncate">
              sedyofarm
            </div>
            <div className="text-[9.5px] lg:text-[10px] text-muted font-bold tracking-wider truncate">
              AKSARA PEDULI • FKH UGM
            </div>
          </div>
        </Link>

        {/* Desktop Main Navigation Links (filtered by Super Admin CMS visibility) */}
        <nav aria-label="Navigasi utama" className="hidden lg:flex items-center gap-8">
          {visibleNavItems.map((item) => {
            const active = isActive(item.slug);
            const target = href(item.slug);
            return (
              <Link
                key={item.slug || 'home'}
                href={target}
                prefetch={true}
                onClick={() => setPendingPath(target)}
                className={`relative py-1 text-sm font-bold transition-colors ${
                  active ? 'text-forest-900' : 'text-muted hover:text-forest-800'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-1 h-0.5 rounded-full bg-forest-800" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right Actions: Desktop CTA only | Mobile Hamburger only */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/id/products"
            prefetch={true}
            onClick={() => setPendingPath('/id/products')}
            className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-forest-800 hover:bg-forest-900 text-white px-5 py-2.5 text-sm font-bold transition whitespace-nowrap"
          >
            Lihat Produk <ArrowUpRight size={15} />
          </Link>

          <button
            type="button"
            aria-label={open ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="lg:hidden w-10 h-10 rounded-xl bg-forest-100 text-forest-900 grid place-items-center border border-line"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer — Simple stacked text links */}
      {open && (
        <div className="lg:hidden border-t border-line bg-white px-5 py-4 shadow-xl">
          <nav aria-label="Navigasi mobile" className="divide-y divide-line/60">
            {visibleNavItems.map((item) => {
              const active = isActive(item.slug);
              const target = href(item.slug);
              return (
                <Link
                  key={item.slug || 'home'}
                  href={target}
                  prefetch={true}
                  onClick={() => {
                    setPendingPath(target);
                    setOpen(false);
                  }}
                  className={`flex items-center justify-between py-3 text-[15px] transition-colors ${
                    active
                      ? 'font-extrabold text-forest-900'
                      : 'font-semibold text-ink/75 hover:text-forest-800'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && <span className="w-1.5 h-1.5 rounded-full bg-forest-800" />}
                </Link>
              );
            })}
          </nav>

          <div className="pt-4 mt-2 border-t border-line">
            <Link
              href="/id/products"
              prefetch={true}
              onClick={() => {
                setPendingPath('/id/products');
                setOpen(false);
              }}
              className="btn btn-primary w-full"
            >
              Jelajahi Katalog Produk <ArrowUpRight size={15} />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
