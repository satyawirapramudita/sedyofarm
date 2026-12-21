'use client';

import { useCallback, useEffect, useMemo, useState, FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import AdminProductCard from '@/components/admin-product-card';
import { cachedFetchJson, invalidateClientCache } from '@/lib/client-cache';
import { isSellerLivestockCategory } from '@/lib/utils';

type NonCattleForm = {
  id?: string;
  categorySlug: 'complete-feed' | 'tali-medis' | 'alat-deteksi-estrus-ib';
  titleId: string;
  priceAmount: string;
  priceUnit: string;
  descriptionId: string;
  ownerName: string;
  ownerWhatsapp: string;
  marketplaceShopee: string;
  marketplaceTokopedia: string;
  imageUrl: string;
};

type PartnerGroupOption = {
  id: string;
  slug: string;
  name_id: string;
  location: string;
};

type RawFarmer = {
  id: string;
  display_name: string;
  partner_group_id: string | null;
  whatsapp_number: string | null;
  account_status: string;
  role: string;
  group_name: string | null;
  group_location: string | null;
};

type FarmerEntry = {
  id: string;
  displayName: string;
  partnerGroupId: string;
  groupName: string;
  location: string;
  whatsappNumber: string;
  accountStatus: string;
  products: any[];
};

/**
 * Extracts 1-2 uppercase initials from a farmer's display name for the avatar badge.
 *
 * @param name - Full display name
 * @returns 1-2 uppercase initials (e.g., "Budi Santoso" -> "BS")
 */
function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

const EMPTY_FORM: NonCattleForm = {
  categorySlug: 'complete-feed',
  titleId: '',
  priceAmount: '',
  priceUnit: '/ karung',
  descriptionId: '',
  ownerName: '',
  ownerWhatsapp: '',
  marketplaceShopee: '',
  marketplaceTokopedia: '',
  imageUrl: '/images/aksara/complete-feed.jpg',
};

/**
 * Matches cattle products to their owning farmer (registered seller or offline owner_profile)
 * so Admin / Super Admin can select a farmer first and inspect only that farmer's cattle.
 *
 * @param rawFarmers - Registered seller accounts from `/api/admin/products`
 * @param cattleProducts - Cattle products (Pedet, Pejantan, Indukan)
 * @returns Sorted list of FarmerEntry with their attached cattle products
 */
function buildFarmerDirectory(rawFarmers: RawFarmer[], cattleProducts: any[]): FarmerEntry[] {
  const map = new Map<string, FarmerEntry>();
  const nameGroupIndex = new Map<string, string>();

  for (const f of rawFarmers) {
    const entry: FarmerEntry = {
      id: f.id,
      displayName: f.display_name || 'Peternak',
      partnerGroupId: f.partner_group_id || 'unknown',
      groupName: f.group_name || 'Belum diatur',
      location: f.group_location || 'Banyurejo, Tempel',
      whatsappNumber: f.whatsapp_number || '',
      accountStatus: f.account_status || 'active',
      products: [],
    };
    map.set(entry.id, entry);
    if (f.display_name) {
      const key = `${f.display_name.trim().toLowerCase()}::${entry.partnerGroupId}`;
      nameGroupIndex.set(key, entry.id);
    }
  }

  for (const p of cattleProducts) {
    let matchedId: string | undefined;

    if (p.owner_seller_id && map.has(p.owner_seller_id)) {
      matchedId = p.owner_seller_id;
    } else if (p.created_by && map.has(p.created_by)) {
      matchedId = p.created_by;
    } else if (p.owner_name) {
      const key = `${String(p.owner_name).trim().toLowerCase()}::${p.partner_group_id || 'unknown'}`;
      matchedId = nameGroupIndex.get(key);
    }

    if (!matchedId) {
      const syntheticId = p.owner_profile_id
        ? `owner:${p.owner_profile_id}`
        : `group:${p.partner_group_id || 'unknown'}:unassigned`;
      if (!map.has(syntheticId)) {
        map.set(syntheticId, {
          id: syntheticId,
          displayName: p.owner_name || `Peternak (${p.group_name || 'Kelompok Ternak'})`,
          partnerGroupId: p.partner_group_id || 'unknown',
          groupName: p.group_name || 'Kelompok Ternak',
          location: p.group_location || 'Banyurejo, Tempel',
          whatsappNumber: p.owner_whatsapp || '',
          accountStatus: 'active',
          products: [],
        });
      }
      matchedId = syntheticId;
    }

    map.get(matchedId)!.products.push(p);
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.products.length !== a.products.length) return b.products.length - a.products.length;
    return a.displayName.localeCompare(b.displayName, 'id');
  });
}

/**
 * Admin Product Manager — 2-Step Flow matching Figma DA3a -> DA3b & A3a -> A3b.
 * - Mode Tab 1: Produk Sapi (Pilih Peternak)
 *   - Step 1: Filter Kelompok Ternak + Search + Farmer Cards
 *   - Step 2: Dedicated farmer product page showing ONLY that farmer's cattle products
 * - Mode Tab 2: Produk Non-Sapi / Inovasi (Pakan, Inseminator, Tali Medis)
 *   - Inline Form Produk Admin (Non-Sapi) + isolated micro-frontend AdminProductCard
 */
export default function AdminReviewsClient({ userRole }: { userRole: string }) {
  const isSuperAdmin = userRole === 'super_admin';
  const [rows, setRows] = useState<any[]>([]);
  const [rawFarmers, setRawFarmers] = useState<RawFarmer[]>([]);
  const [partnerGroups, setPartnerGroups] = useState<PartnerGroupOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Navigation state: Mode Tab & Selected Farmer (Step 1 vs Step 2)
  const [modeTab, setModeTab] = useState<'cattle' | 'non-cattle'>('cattle');
  const [selectedFarmerId, setSelectedFarmerId] = useState<string | null>(null);

  // Step 1 filters (Farmer picker)
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [farmerSearch, setFarmerSearch] = useState<string>('');

  // Step 2 / Non-cattle category sub-filter
  const [cattleFilter, setCattleFilter] = useState<string>('all');
  const [nonCattleFilter, setNonCattleFilter] = useState<string>('all');

  // Feedback, non-cattle form & delete modal state
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<NonCattleForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  // Sync URL query (?farmer=... or ?tab=non-cattle) so Back button & reload feel native
  useEffect(() => {
    function syncFromUrl() {
      const sp = new URLSearchParams(window.location.search);
      const tab = sp.get('tab');
      const farmer = sp.get('farmer');
      if (isSuperAdmin && tab === 'non-cattle') {
        setModeTab('non-cattle');
        setSelectedFarmerId(null);
      } else {
        setModeTab('cattle');
        setSelectedFarmerId(farmer || null);
      }
    }
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [isSuperAdmin]);

  const updateUrlState = useCallback((nextTab: 'cattle' | 'non-cattle', nextFarmerId: string | null) => {
    const url = new URL(window.location.href);
    url.searchParams.delete('tab');
    url.searchParams.delete('farmer');
    if (nextTab === 'non-cattle') {
      url.searchParams.set('tab', 'non-cattle');
    } else if (nextFarmerId) {
      url.searchParams.set('farmer', nextFarmerId);
    }
    window.history.pushState({}, '', url.toString());
  }, []);

  const openFarmerProducts = useCallback(
    (farmerId: string) => {
      setSelectedFarmerId(farmerId);
      setCattleFilter('all');
      setMessage('');
      setError('');
      updateUrlState('cattle', farmerId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [updateUrlState]
  );

  const backToFarmerPicker = useCallback(() => {
    setSelectedFarmerId(null);
    setCattleFilter('all');
    setMessage('');
    setError('');
    updateUrlState('cattle', null);
  }, [updateUrlState]);

  const switchModeTab = useCallback(
    (nextTab: 'cattle' | 'non-cattle') => {
      setModeTab(nextTab);
      setSelectedFarmerId(null);
      setShowForm(false);
      setMessage('');
      setError('');
      updateUrlState(nextTab, null);
    },
    [updateUrlState]
  );

  async function load(force = false) {
    setLoading(true);
    setError('');
    try {
      const j = await cachedFetchJson('/api/admin/products', { force });
      setRows(j.products || []);
      setRawFarmers(j.farmers || []);
      setPartnerGroups(j.partnerGroups || []);
    } catch (e: any) {
      setError(e.message || 'Gagal memuat data produk dan peternak.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const cattleProducts = useMemo(
    () => rows.filter((p) => isSellerLivestockCategory(p.category_slug)),
    [rows]
  );

  const nonCattleProducts = useMemo(
    () => rows.filter((p) => !isSellerLivestockCategory(p.category_slug)),
    [rows]
  );

  const farmers = useMemo(
    () => buildFarmerDirectory(rawFarmers, cattleProducts),
    [rawFarmers, cattleProducts]
  );

  const filteredFarmers = useMemo(() => {
    const q = farmerSearch.trim().toLowerCase();
    return farmers.filter((f) => {
      if (groupFilter !== 'all' && f.partnerGroupId !== groupFilter) return false;
      if (!q) return true;
      return (
        f.displayName.toLowerCase().includes(q) ||
        f.groupName.toLowerCase().includes(q) ||
        f.location.toLowerCase().includes(q)
      );
    });
  }, [farmers, groupFilter, farmerSearch]);

  const selectedFarmer = useMemo(
    () => (selectedFarmerId ? farmers.find((f) => f.id === selectedFarmerId) || null : null),
    [farmers, selectedFarmerId]
  );

  const selectedFarmerProducts = useMemo(() => {
    if (!selectedFarmer) return [];
    if (cattleFilter === 'all') return selectedFarmer.products;
    return selectedFarmer.products.filter((p) => p.category_slug === cattleFilter);
  }, [selectedFarmer, cattleFilter]);

  const filteredNonCattle = useMemo(() => {
    if (nonCattleFilter === 'all') return nonCattleProducts;
    return nonCattleProducts.filter((p) => p.category_slug === nonCattleFilter);
  }, [nonCattleProducts, nonCattleFilter]);

  function openNewNonCattle() {
    setForm(EMPTY_FORM);
    setShowForm(true);
    setMessage('');
    setError('');
  }

  const openEditNonCattle = useCallback((p: any) => {
    setForm({
      id: p.id,
      categorySlug: p.category_slug,
      titleId: p.title_id || '',
      priceAmount: p.price_amount_idr ? String(p.price_amount_idr) : '',
      priceUnit: p.price_unit || '',
      descriptionId: p.description_id || '',
      ownerName: p.owner_name || '',
      ownerWhatsapp: p.owner_whatsapp || '',
      marketplaceShopee: p.shopee_url || '',
      marketplaceTokopedia: p.tokopedia_url || '',
      imageUrl: p.image_url || '/images/aksara/complete-feed.jpg',
    });
    setShowForm(true);
    setMessage('');
    setError('');
  }, []);

  const handleProductPatched = useCallback(
    (id: string, patch: Record<string, any>, toastMessage: string) => {
      setRows((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
      invalidateClientCache('/api/admin/products');
      setError('');
      setMessage(toastMessage);
    },
    []
  );

  const handleCardError = useCallback((msg: string) => {
    setMessage('');
    setError(msg);
  }, []);

  const handleRequestDelete = useCallback((target: { id: string; title: string }) => {
    setDeleteTarget(target);
  }, []);

  async function saveNonCattle(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const payload = {
        categorySlug: form.categorySlug,
        partnerGroupId: 'group-sedyo-makmur',
        titleId: form.titleId,
        descriptionId: form.descriptionId,
        priceAmount: form.priceAmount ? Number(form.priceAmount) : null,
        priceUnit: form.priceUnit || null,
        priceType: form.priceAmount ? 'fixed' : 'contact_for_quote',
        ownerName: form.ownerName.trim() || undefined,
        ownerWhatsapp: form.ownerWhatsapp.trim() || '',
        marketplaceShopee: form.marketplaceShopee.trim() || '',
        marketplaceTokopedia: form.marketplaceTokopedia.trim() || '',
        mediaUrls: form.imageUrl ? [form.imageUrl] : [],
      };
      const url = form.id ? `/api/products/${form.id}` : '/api/products';
      const method = form.id ? 'PUT' : 'POST';
      const r = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!r.ok) {
        setError(j.error || 'Gagal menyimpan produk.');
        return;
      }
      setMessage(
        form.id ? 'Produk berhasil diperbarui dan ditayangkan.' : 'Produk baru berhasil ditambahkan dan tayang.'
      );
      setShowForm(false);
      invalidateClientCache('/api/admin/products');
      await load(true);
    } catch {
      setError('Terjadi kesalahan jaringan saat menyimpan produk.');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(deleteTarget.id);
    setError('');
    try {
      const r = await fetch(`/api/products/${deleteTarget.id}`, { method: 'DELETE' });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const removedId = deleteTarget.id;
      const removedTitle = deleteTarget.title;
      setRows((prev) => prev.filter((item) => item.id !== removedId));
      invalidateClientCache('/api/admin/products');
      setMessage(`Produk "${removedTitle}" berhasil dihapus.`);
      setDeleteTarget(null);
    } catch (e: any) {
      setError(e.message || 'Gagal menghapus produk.');
    } finally {
      setBusy(null);
    }
  }

  // ============================================================================
  // STEP 2 VIEW — PRODUK SAPI MILIK PETERNAK TERPILIH (DA3b & A3b)
  // ============================================================================
  if (modeTab === 'cattle' && selectedFarmerId) {
    return (
      <div className="space-y-5">
        <div>
          <button
            type="button"
            onClick={backToFarmerPicker}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-forest-800 hover:text-forest-900 transition"
          >
            <ArrowLeft size={14} />
            <span className="sm:hidden">Ganti Peternak</span>
            <span className="hidden sm:inline">Kembali ke Pilih Peternak</span>
          </button>

          <div className="flex flex-wrap items-start justify-between gap-4 mt-3">
            <div>
              <div className="eyebrow">KELOLA PRODUK ADMIN • {selectedFarmer?.groupName || 'PETERNAK'}</div>
              <h1 className="h1 text-forest-900 mt-1.5">
                {selectedFarmer ? selectedFarmer.displayName : 'Produk Peternak'}
              </h1>
              {selectedFarmer && (
                <p className="text-sm text-muted mt-1.5">
                  {selectedFarmer.location} • <b>{selectedFarmer.products.length} Produk Sapi</b>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link href="/seller/products/new" className="btn btn-primary !min-h-[40px] !py-1.5 text-xs">
                <Plus size={15} /> Tambah Ternak Sapi
              </Link>
              <button
                type="button"
                onClick={() => load(true)}
                className="btn btn-outline !min-h-[40px] !py-1.5 !px-3 text-xs"
              >
                <RefreshCw size={14} /> Muat Ulang
              </button>
            </div>
          </div>
        </div>

        {message && (
          <div className="notice notice-green flex items-center gap-2">
            <CheckCircle2 size={16} /> {message}
          </div>
        )}
        {error && <div className="notice notice-red">{error}</div>}

        {loading ? (
          <div className="empty">Memuat produk peternak...</div>
        ) : !selectedFarmer ? (
          <div className="empty">
            <Users size={32} className="mx-auto mb-3 text-muted" />
            <b>Peternak tidak ditemukan</b>
            <p className="text-xs text-muted mt-1">Silakan kembali ke halaman Pilih Peternak.</p>
            <button type="button" onClick={backToFarmerPicker} className="btn btn-primary mt-4 text-xs">
              <ArrowLeft size={14} /> Kembali ke Pilih Peternak
            </button>
          </div>
        ) : (
          <>
            {/* Cattle-only category filter chips */}
            <div className="flex gap-2 flex-wrap">
              {[
                ['all', `Semua (${selectedFarmer.products.length})`],
                ['pedet-sapi', 'Pedet'],
                ['pejantan-sapi', 'Pejantan'],
                ['indukan-sapi', 'Indukan'],
              ].map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setCattleFilter(v)}
                  className={`pill px-3.5 py-1.5 text-xs ${
                    cattleFilter === v
                      ? 'bg-forest-900 text-white'
                      : 'bg-white border border-line text-muted hover:border-forest-700'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>

            {/* Clean original product card grid — ONLY this farmer's cattle */}
            {selectedFarmerProducts.length ? (
              <div className="grid md:grid-cols-2 gap-4">
                {selectedFarmerProducts.map((p) => (
                  <AdminProductCard
                    key={p.id}
                    product={p}
                    onEditNonCattle={openEditNonCattle}
                    onRequestDelete={handleRequestDelete}
                    onProductPatched={handleProductPatched}
                    onError={handleCardError}
                  />
                ))}
              </div>
            ) : (
              <div className="empty">
                <Package size={32} className="mx-auto mb-3 text-muted" />
                <b>
                  {cattleFilter === 'all'
                    ? `${selectedFarmer.displayName} belum memiliki produk sapi`
                    : 'Belum ada produk sapi di kategori ini'}
                </b>
                <p className="text-xs text-muted mt-1">
                  Anda dapat membantu menambahkan listing Pedet, Pejantan, atau Indukan untuk peternak ini.
                </p>
                <Link href="/seller/products/new" className="btn btn-primary mt-4 text-xs">
                  <Plus size={14} /> Tambah Ternak Sapi
                </Link>
              </div>
            )}
          </>
        )}

        {deleteTarget && (
          <div className="modal-backdrop">
            <div className="modal">
              <div className="font-extrabold text-lg text-red-700">Hapus Produk?</div>
              <p className="text-sm text-muted mt-3">
                Yakin ingin menghapus <b>{deleteTarget.title}</b> dari katalog publik?
              </p>
              <div className="flex gap-3 mt-6">
                <button type="button" className="btn btn-outline flex-1" onClick={() => setDeleteTarget(null)}>
                  Batal
                </button>
                <button
                  type="button"
                  className="btn !bg-red-700 !text-white flex-1"
                  disabled={!!busy}
                  onClick={confirmDelete}
                >
                  {busy ? 'Menghapus...' : 'Ya, Hapus'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // STEP 1 VIEW (PILIH PETERNAK — DA3a & A3a) & NON-SAPI / INOVASI TAB
  // ============================================================================
  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="eyebrow">KELOLA PRODUK ADMIN &amp; SUPER ADMIN</div>
          <h1 className="h1 text-forest-900 mt-1.5">
            {modeTab === 'cattle' ? (
              <>
                <span className="sm:hidden">Pilih Peternak</span>
                <span className="hidden sm:inline">Kelola Produk — Pilih Peternak</span>
              </>
            ) : (
              'Produk Non-Sapi & Inovasi'
            )}
          </h1>
          <p className="text-sm text-muted mt-1.5">
            {modeTab === 'cattle'
              ? 'Filter berdasarkan kelompok ternak lalu pilih peternak untuk melihat dan mengelola produk sapi miliknya.'
              : 'Kelola produk Pakan (Complete Feed), Inseminator, dan Tali Medis yang dikelola Admin FKH UGM.'}
          </p>
        </div>

        {modeTab === 'non-cattle' && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={openNewNonCattle} className="btn btn-primary !min-h-[40px] !py-1.5 text-xs">
              <Plus size={15} /> Produk Non-Sapi
            </button>
            <button
              type="button"
              onClick={() => load(true)}
              className="btn btn-outline !min-h-[40px] !py-1.5 !px-3 text-xs"
            >
              <RefreshCw size={14} /> Muat Ulang
            </button>
          </div>
        )}
      </div>

      {/* MODE TABS: Only Super Admin can switch to Produk Non-Sapi / Inovasi */}
      {isSuperAdmin && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => switchModeTab('cattle')}
            className={`pill px-4 py-2 text-xs font-bold transition ${
              modeTab === 'cattle'
                ? 'bg-forest-900 text-white'
                : 'bg-white border border-line text-forest-900 hover:border-forest-700'
            }`}
          >
            <span className="sm:hidden">Sapi (Peternak)</span>
            <span className="hidden sm:inline">Produk Sapi (Pilih Peternak)</span>
          </button>
          <button
            type="button"
            onClick={() => switchModeTab('non-cattle')}
            className={`pill px-4 py-2 text-xs font-bold transition ${
              modeTab === 'non-cattle'
                ? 'bg-forest-900 text-white'
                : 'bg-white border border-line text-forest-900 hover:border-forest-700'
            }`}
          >
            <span className="sm:hidden">Non-Sapi / Inovasi ({nonCattleProducts.length})</span>
            <span className="hidden sm:inline">Produk Non-Sapi / Inovasi ({nonCattleProducts.length})</span>
          </button>
        </div>
      )}

      {message && (
        <div className="notice notice-green flex items-center gap-2">
          <CheckCircle2 size={16} /> {message}
        </div>
      )}
      {error && <div className="notice notice-red">{error}</div>}

      {/* ==================================================================== */}
      {/* TAB 1: PILIH PETERNAK (STEP 1 — 1:1 DENGAN FIGMA DA3a & A3a)         */}
      {/* ==================================================================== */}
      {modeTab === 'cattle' && (
        <div className="space-y-4">
          {/* FILTER KELOMPOK TERNAK & SEARCH */}
          <div className="card p-4 sm:px-5 sm:py-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <span className="text-[11px] font-extrabold tracking-wider uppercase text-muted sm:hidden">
                  Filter Kelompok Ternak
                </span>
                <span className="hidden sm:inline text-xs font-bold text-muted shrink-0">Kelompok Ternak:</span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setGroupFilter('all')}
                    className={`pill px-3.5 py-1.5 text-xs font-bold transition ${
                      groupFilter === 'all'
                        ? 'bg-forest-900 text-white'
                        : 'bg-white border border-line text-muted hover:border-forest-700'
                    }`}
                  >
                    <span className="sm:hidden">Semua</span>
                    <span className="hidden sm:inline">Semua Kelompok</span>
                  </button>
                  {partnerGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGroupFilter(g.id)}
                      className={`pill px-3.5 py-1.5 text-xs font-bold transition ${
                        groupFilter === g.id
                          ? 'bg-forest-900 text-white'
                          : 'bg-white border border-line text-muted hover:border-forest-700'
                      }`}
                    >
                      {g.name_id.replace(/^Kelompok Ternak\s+/i, '')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative w-full lg:w-72 shrink-0">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  value={farmerSearch}
                  onChange={(e) => setFarmerSearch(e.target.value)}
                  placeholder="Cari nama peternak..."
                  aria-label="Cari nama peternak"
                  className="input !pl-9 !min-h-[40px] !bg-ivory/70 text-xs sm:text-sm"
                />
              </div>
            </div>
          </div>

          {/* FARMER CARDS LIST */}
          {loading ? (
            <div className="empty">Memuat daftar peternak...</div>
          ) : filteredFarmers.length ? (
            <div className="space-y-3">
              {filteredFarmers.map((f) => {
                const shortLocation = f.location.split(',')[0]?.trim() || f.location;
                return (
                  <div
                    key={f.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openFarmerProducts(f.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openFarmerProducts(f.id);
                      }
                    }}
                    className="card p-4 sm:px-5 sm:py-4 flex items-center justify-between gap-4 cursor-pointer hover:border-forest-700 hover:shadow-sm transition group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {/* Circular Initials Avatar (Desktop, matching Figma DA3a) */}
                      <div
                        aria-hidden="true"
                        className="hidden sm:flex w-11 h-11 rounded-full bg-forest-50 border border-forest-100 text-forest-900 font-extrabold text-sm items-center justify-center shrink-0"
                      >
                        {getInitials(f.displayName)}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-extrabold text-forest-900 text-sm sm:text-base leading-snug truncate">
                            {f.displayName}
                          </h2>
                          <span className="pill pill-green text-[11px]">
                            <span className="sm:hidden">{f.groupName.replace(/^Kelompok Ternak\s+/i, '')}</span>
                            <span className="hidden sm:inline">{f.groupName}</span>
                          </span>
                          {f.accountStatus === 'pending' && (
                            <span className="pill pill-yellow text-[11px]">Menunggu Persetujuan</span>
                          )}
                        </div>
                        <p className="text-xs text-muted mt-1 truncate">
                          <span className="sm:hidden">
                            {shortLocation} • {f.products.length} Produk Sapi
                          </span>
                          <span className="hidden sm:inline">
                            {shortLocation}
                            {f.whatsappNumber ? ` • WhatsApp ${f.whatsappNumber}` : ''}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {/* Dedicated cattle count pill on Desktop (matching Figma DA3a) */}
                      <span className="hidden sm:inline-flex items-center rounded-full bg-ivory border border-line px-3 py-1.5 text-xs font-bold text-forest-900">
                        {f.products.length} Produk Sapi
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openFarmerProducts(f.id);
                        }}
                        className="btn btn-primary !min-h-[38px] !py-1.5 !px-3.5 sm:!px-4 text-xs shrink-0 group-hover:opacity-95"
                      >
                        <span className="sm:hidden">Lihat</span>
                        <span className="hidden sm:inline">Lihat Produk</span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty">
              <Users size={32} className="mx-auto mb-3 text-muted" />
              <b>Tidak ada peternak ditemukan</b>
              <p className="text-xs text-muted mt-1">
                Coba ubah filter kelompok ternak atau kata kunci pencarian.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: PRODUK NON-SAPI / INOVASI (SUPER ADMIN ONLY)                  */}
      {/* ==================================================================== */}
      {isSuperAdmin && modeTab === 'non-cattle' && (
        <div className="space-y-5">
          {/* FORM PRODUK ADMIN (NON-SAPI — 1:1 DENGAN FIGMA A4 & DA4) */}
          {showForm && (
            <form onSubmit={saveNonCattle} className="card p-6 space-y-4 border-2 border-forest-900">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="h3 text-forest-900">
                    {form.id
                      ? 'Edit Produk Admin (Non-Sapi)'
                      : 'Tambah Produk Admin (Pakan, Tali Medis & Inseminator)'}
                  </h2>
                  <p className="text-xs text-muted mt-1">
                    Perubahan langsung tayang di katalog publik. Tautan marketplace dan kontak WhatsApp bersifat
                    opsional.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="btn btn-outline !min-h-[36px] !py-1.5 !px-3 text-xs"
                >
                  <X size={14} /> Tutup
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="field">
                  <label className="label">Kategori Produk *</label>
                  <select
                    className="input"
                    value={form.categorySlug}
                    onChange={(e) =>
                      setForm((s) => ({ ...s, categorySlug: e.target.value as NonCattleForm['categorySlug'] }))
                    }
                  >
                    <option value="complete-feed">Pakan (Complete Feed)</option>
                    <option value="alat-deteksi-estrus-ib">Inseminator (Deteksi Estrus &amp; IB)</option>
                    <option value="tali-medis">Tali Medis Penanganan Distokia</option>
                  </select>
                </div>

                <div className="field">
                  <label className="label">URL Foto Produk</label>
                  <input
                    className="input"
                    value={form.imageUrl}
                    onChange={(e) => setForm((s) => ({ ...s, imageUrl: e.target.value }))}
                    placeholder="/images/aksara/complete-feed.jpg"
                  />
                </div>

                <div className="field sm:col-span-2">
                  <label className="label">Nama Produk *</label>
                  <input
                    className="input"
                    value={form.titleId}
                    onChange={(e) => setForm((s) => ({ ...s, titleId: e.target.value }))}
                    required
                    minLength={5}
                    placeholder="Contoh: Complete Feed Sapi Potong 50 kg"
                  />
                </div>

                <div className="field">
                  <label className="label">Harga (IDR, Opsional)</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={form.priceAmount}
                    onChange={(e) => setForm((s) => ({ ...s, priceAmount: e.target.value }))}
                    placeholder="245000"
                  />
                </div>

                <div className="field">
                  <label className="label">Satuan (Opsional)</label>
                  <input
                    className="input"
                    value={form.priceUnit}
                    onChange={(e) => setForm((s) => ({ ...s, priceUnit: e.target.value }))}
                    placeholder="/ karung"
                  />
                </div>

                <div className="field sm:col-span-2">
                  <label className="label">Deskripsi &amp; Spesifikasi *</label>
                  <textarea
                    className="input min-h-24"
                    value={form.descriptionId}
                    onChange={(e) => setForm((s) => ({ ...s, descriptionId: e.target.value }))}
                    required
                    minLength={10}
                  />
                </div>

                <div className="field">
                  <label className="label">Nama Kontak Penanggung Jawab (Opsional)</label>
                  <input
                    className="input"
                    value={form.ownerName}
                    onChange={(e) => setForm((s) => ({ ...s, ownerName: e.target.value }))}
                    placeholder="Contoh: Tim Aksara FKH UGM"
                  />
                </div>

                <div className="field">
                  <label className="label">Nomor WhatsApp Kontak (Opsional, +62)</label>
                  <input
                    className="input"
                    value={form.ownerWhatsapp}
                    onChange={(e) => setForm((s) => ({ ...s, ownerWhatsapp: e.target.value }))}
                    placeholder="+628..."
                  />
                </div>

                <div className="field">
                  <label className="label">Tautan Shopee (Opsional, HTTPS)</label>
                  <input
                    className="input"
                    type="url"
                    value={form.marketplaceShopee}
                    onChange={(e) => setForm((s) => ({ ...s, marketplaceShopee: e.target.value }))}
                    placeholder="https://shopee.co.id/... (kosongkan jika tidak ada)"
                  />
                </div>

                <div className="field">
                  <label className="label">Tautan Tokopedia (Opsional, HTTPS)</label>
                  <input
                    className="input"
                    type="url"
                    value={form.marketplaceTokopedia}
                    onChange={(e) => setForm((s) => ({ ...s, marketplaceTokopedia: e.target.value }))}
                    placeholder="https://tokopedia.com/... (kosongkan jika tidak ada)"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowForm(false)} className="btn btn-outline">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="btn btn-primary">
                  {saving ? 'Menyimpan...' : 'Simpan & Tayangkan'}
                </button>
              </div>
            </form>
          )}

          {/* NON-CATTLE CATEGORY CHIPS */}
          <div className="flex gap-2 flex-wrap">
            {[
              ['all', `Semua (${nonCattleProducts.length})`],
              ['complete-feed', 'Pakan'],
              ['alat-deteksi-estrus-ib', 'Inseminator'],
              ['tali-medis', 'Tali Medis'],
            ].map(([v, l]) => (
              <button
                key={v}
                type="button"
                onClick={() => setNonCattleFilter(v)}
                className={`pill px-3.5 py-1.5 text-xs ${
                  nonCattleFilter === v
                    ? 'bg-forest-900 text-white'
                    : 'bg-white border border-line text-muted hover:border-forest-700'
                }`}
              >
                {l}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="empty">Memuat produk non-sapi...</div>
          ) : filteredNonCattle.length ? (
            <div className="grid md:grid-cols-2 gap-4">
              {filteredNonCattle.map((p) => (
                <AdminProductCard
                  key={p.id}
                  product={p}
                  onEditNonCattle={openEditNonCattle}
                  onRequestDelete={handleRequestDelete}
                  onProductPatched={handleProductPatched}
                  onError={handleCardError}
                />
              ))}
            </div>
          ) : (
            <div className="empty">
              <Package size={32} className="mx-auto mb-3 text-muted" />
              <b>Belum ada produk di kategori ini</b>
            </div>
          )}
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="font-extrabold text-lg text-red-700">Hapus Produk?</div>
            <p className="text-sm text-muted mt-3">
              Yakin ingin menghapus <b>{deleteTarget.title}</b> dari katalog publik?
            </p>
            <div className="flex gap-3 mt-6">
              <button type="button" className="btn btn-outline flex-1" onClick={() => setDeleteTarget(null)}>
                Batal
              </button>
              <button
                type="button"
                className="btn !bg-red-700 !text-white flex-1"
                disabled={!!busy}
                onClick={confirmDelete}
              >
                {busy ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
