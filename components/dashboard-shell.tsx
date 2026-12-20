'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  PlusCircle,
  UserRound,
  Users,
  ChartNoAxesColumn,
  Activity,
  FileText,
  ShieldCheck,
  Newspaper,
  Images,
} from 'lucide-react';
import LogoutButton from './logout-button';

const SELLER_LINKS = [
  { href: '/seller/dashboard', label: 'Ringkasan', short: 'Ringkasan', Icon: LayoutDashboard },
  { href: '/seller/products', label: 'Daftar Ternak', short: 'Ternak Saya', Icon: Package },
  { href: '/seller/products/new', label: 'Tambah Ternak', short: 'Tambah', Icon: PlusCircle },
  { href: '/seller/profile', label: 'Profil & Kontak', short: 'Profil', Icon: UserRound },
] as const;

const ADMIN_BASE_LINKS = [
  { href: '/admin/dashboard', label: 'Ringkasan', short: 'Ringkasan', Icon: LayoutDashboard },
  { href: '/admin/reviews', label: 'Kelola Produk', short: 'Produk', Icon: Package },
  { href: '/admin/sellers', label: 'Kelola Penjual', short: 'Penjual', Icon: Users },
  { href: '/admin/analytics', label: 'Analitik', short: 'Analitik', Icon: ChartNoAxesColumn },
  { href: '/admin/health', label: 'Kesehatan Sistem', short: 'Sistem', Icon: Activity },
  { href: '/admin/profile', label: 'Profil & Sandi', short: 'Profil', Icon: UserRound },
] as const;

/**
 * Greenfield Responsive Portal Shell (Pure Tailwind — zero legacy CSS).
 * - Desktop (>= lg): Sticky topbar + 260px left sidebar + fluid workspace
 * - Mobile (< lg): Compact topbar + fixed bottom navigation bar
 */
export default function DashboardShell({
  children,
  user,
  active,
  mode = 'seller',
}: {
  children: React.ReactNode;
  user: any;
  active: string;
  mode?: 'seller' | 'admin';
}) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const effectiveActive = pendingHref ?? active;
  const isSuperAdmin = user?.role === 'super_admin';
  const adminLinks = isSuperAdmin
    ? [
        ...ADMIN_BASE_LINKS.slice(0, 3),
        { href: '/admin/activities', label: 'Kelola Kegiatan', short: 'Kegiatan', Icon: Newspaper },
        { href: '/admin/cms', label: 'CMS Visibilitas', short: 'CMS', Icon: FileText },
        { href: '/admin/images', label: 'Kelola Gambar', short: 'Gambar', Icon: Images },
        ...ADMIN_BASE_LINKS.slice(3),
      ]
    : [...ADMIN_BASE_LINKS];

  const links = mode === 'admin' ? adminLinks : [...SELLER_LINKS];
  const mobileLinks = mode === 'admin' ? [...ADMIN_BASE_LINKS.slice(0, 4)] : [...SELLER_LINKS];

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 h-[64px] lg:h-[76px] bg-white/95 backdrop-blur border-b border-line px-4 lg:px-8 flex items-center justify-between gap-3">
        <Link href="/id" className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 lg:w-10 lg:h-10 rounded-xl bg-forest-800 text-harvest grid place-items-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="font-extrabold text-sm lg:text-base text-forest-900 truncate">
              sedyofarm
            </div>
            <div className="text-[9.5px] lg:text-[10px] tracking-wider text-muted font-bold truncate">
              {mode === 'admin'
                ? isSuperAdmin
                  ? 'SUPER ADMIN PORTAL • AKSARA FKH'
                  : 'ADMIN PORTAL • AKSARA FKH'
                : 'PORTAL PENJUAL • AKSARA FKH'}
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            href={mode === 'admin' ? '/admin/profile' : '/seller/profile'}
            onClick={() => setPendingHref(mode === 'admin' ? '/admin/profile' : '/seller/profile')}
            className="hidden sm:block text-right leading-tight hover:opacity-80 transition"
            title="Profil & Ubah Kata Sandi"
          >
            <div className="text-sm font-extrabold text-ink">{user.displayName}</div>
            <div className="text-xs text-muted">
              {isSuperAdmin ? 'Super Admin' : user.role === 'admin' ? 'Admin' : 'Peternak'}
            </div>
          </Link>
          <LogoutButton />
        </div>
      </header>

      {/* Body Shell */}
      <div className="flex-1 flex min-w-0">
        {/* Desktop Sidebar (Sticky below 76px header on scroll) */}
        <aside className="hidden lg:flex flex-col w-[260px] shrink-0 bg-white border-r border-line p-5 sticky top-[76px] h-[calc(100vh-76px)] overflow-y-auto self-start">
          <div className="text-[10px] font-extrabold tracking-widest uppercase text-muted px-3 mb-3">
            {mode === 'admin' ? 'MENU UTAMA ADMIN' : 'MENU PENJUAL'}
          </div>
          <nav className="space-y-1 flex-1">
            {links.map(({ href, label, Icon }) => {
              const isCurrent = effectiveActive === href;
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setPendingHref(href)}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${
                    isCurrent
                      ? 'bg-forest-100 text-forest-900'
                      : 'text-muted hover:bg-ivory hover:text-forest-900'
                  }`}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-line pt-4 mt-4">
            <Link
              href="/id"
              className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold text-muted hover:bg-ivory hover:text-forest-900 transition"
            >
              ← Kembali ke Website
            </Link>
          </div>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-12">
          <div className="max-w-5xl mx-auto">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-line grid grid-cols-4 px-2 py-1.5 shadow-soft"
      >
        {mobileLinks.map(({ href, short, Icon }) => {
          const isCurrent = effectiveActive === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setPendingHref(href)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-bold transition ${
                isCurrent ? 'bg-forest-100 text-forest-900' : 'text-muted hover:text-forest-900'
              }`}
            >
              <Icon size={18} />
              <span className="truncate max-w-full">{short}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
