'use client';

import { useEffect, useState, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  UploadCloud,
  ChevronLeft,
  ChevronRight,
  Search,
  Users,
  X,
  Check,
  Sparkles,
} from 'lucide-react';
import { LoadingModal, SuccessModal, ErrorModal, ConfirmModal } from '@/components/ui/feedback-modal';
import { triggerNavigationSkeleton } from '@/components/ui/navigation-progress';

type ContactOption = {
  id: string;
  displayName: string;
  role?: string;
  roleLabel?: string;
  partnerGroupId: string | null;
  partnerGroupName: string;
  whatsappMasked: string | null;
  hasWhatsapp: boolean;
};

type CurrentUserInfo = {
  id: string;
  displayName: string;
  whatsappNumber: string;
  role?: string;
};

const QUICK_HEALTH_CHIPS = [
  'Vaksinasi PMK lengkap',
  'Obat cacing rutin',
  'Nafsu makan sangat baik',
  'Kelahiran normal tanpa distokia',
];

/**
 * Greenfield 3-Step Cattle Wizard — 1:1 with Figma Seller Portal v2 (M6a-M6e / D6a-D6d)
 * and Admin Portal v2 (A2b / DA1b):
 * - Step 1/3: Data Utama Ternak (Kategori: Pedet/Pejantan/Indukan, Identitas, Umur, Bobot, Kelamin)
 * - Step 2/3: Riwayat Kesehatan & Reproduksi (Opsional + quick helper chips)
 * - Step 3/3: Foto Ternak (upload + preview below + x delete confirmation modal),
 *             Harga Penawaran (opsional), & Contact Person (Akun Sendiri / Cari Akun Penjual & Admin)
 * - Complete Loading, Success, and Error Pop-up Modals
 */
export default function NewProductForm({
  groupId,
  product,
  currentSeller,
}: {
  groupId: string;
  product?: any;
  currentSeller?: CurrentUserInfo;
}) {
  const router = useRouter();
  const isEdit = Boolean(product?.id);
  const isAdminActor = currentSeller?.role === 'admin' || currentSeller?.role === 'super_admin';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [categorySlug, setCategorySlug] = useState<'pedet-sapi' | 'pejantan-sapi' | 'indukan-sapi'>(
    (['pedet-sapi', 'pejantan-sapi', 'indukan-sapi'].includes(product?.category_slug)
      ? product.category_slug
      : 'pedet-sapi') as 'pedet-sapi' | 'pejantan-sapi' | 'indukan-sapi'
  );
  const [titleId, setTitleId] = useState(product?.title_id || '');
  const [cattleCode, setCattleCode] = useState(product?.cattle_code || '');
  const [ageMonths, setAgeMonths] = useState(product?.age_months != null ? String(product.age_months) : '');
  const [bodyWeightKg, setBodyWeightKg] = useState(
    product?.body_weight_kg != null ? String(product.body_weight_kg) : ''
  );
  const [sex, setSex] = useState<'Jantan' | 'Betina'>(product?.sex === 'Betina' ? 'Betina' : 'Jantan');
  const [healthSummary, setHealthSummary] = useState(product?.health_summary_public || '');
  const [reproductiveSummary, setReproductiveSummary] = useState(product?.reproductive_summary_public || '');
  const [priceAmount, setPriceAmount] = useState(
    product?.price_amount_idr != null ? String(product.price_amount_idr) : ''
  );

  // Photos state
  const [mediaUrls, setMediaUrls] = useState<string[]>(
    product?.media?.map((m: any) => m.url).filter(Boolean) || []
  );
  const [uploading, setUploading] = useState(false);
  const [deletePhotoIdx, setDeletePhotoIdx] = useState<number | null>(null);

  // Contact Person state
  const initialOtherMode =
    isAdminActor ||
    Boolean(product?.contact_seller_id && currentSeller?.id && product.contact_seller_id !== currentSeller.id);
  const [contactMode, setContactMode] = useState<'self' | 'other_seller'>(initialOtherMode ? 'other_seller' : 'self');
  const [contactSellerId, setContactSellerId] = useState<string>(product?.contact_seller_id || '');
  const [contactLabel, setContactLabel] = useState<string>(
    product?.owner_name
      ? `${product.owner_name}${product.owner_whatsapp ? ` • ${product.owner_whatsapp}` : ''}`
      : ''
  );
  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    product?.partner_group_id || groupId || 'group-sedyo-makmur'
  );

  // Contact Picker Modal/Overlay state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | 'sedyo-makmur' | 'sedyo-manunggal' | 'admin'>('all');
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [searching, setSearching] = useState(false);

  // Feedback modals
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!pickerOpen) return;
    let active = true;
    const controller = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/seller/contacts?q=${encodeURIComponent(searchQuery.trim())}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (active && res.ok) setContacts(json.sellers || []);
      } catch {
        // AbortError or transient network error ignored on live search
      } finally {
        if (active) setSearching(false);
      }
    }, 250);
    return () => {
      active = false;
      controller.abort();
      clearTimeout(t);
    };
  }, [pickerOpen, searchQuery]);

  const filteredContacts = contacts.filter((c) => {
    if (groupFilter === 'all') return true;
    if (groupFilter === 'admin') return c.role === 'admin' || c.role === 'super_admin';
    if (groupFilter === 'sedyo-makmur') return c.partnerGroupId === 'group-sedyo-makmur';
    if (groupFilter === 'sedyo-manunggal') return c.partnerGroupId === 'group-sedyo-manunggal';
    return true;
  });

  async function handlePhotoUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    const remaining = Math.max(0, 5 - mediaUrls.length);
    if (remaining === 0) {
      setErrorMsg('Maksimal 5 foto untuk setiap listing ternak.');
      return;
    }
    setUploading(true);
    try {
      const picked = Array.from(files).slice(0, remaining);
      const uploaded: string[] = [];
      for (const file of picked) {
        const fd = new FormData();
        fd.append('file', file);
        const r = await fetch('/api/uploads', { method: 'POST', body: fd });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Gagal mengunggah foto.');
        uploaded.push(j.url);
      }
      setMediaUrls((prev) => [...prev, ...uploaded]);
    } catch (e: any) {
      setErrorMsg(e.message || 'Gagal mengunggah foto.');
    } finally {
      setUploading(false);
    }
  }

  function appendHealthChip(chip: string) {
    setHealthSummary((prev: string) => {
      if (prev.includes(chip)) return prev;
      return prev.trim() ? `${prev.trim()}, ${chip}` : chip;
    });
  }

  function validateStep1(): boolean {
    if (titleId.trim().length < 5) {
      setErrorMsg('Identitas / nama ternak wajib diisi minimal 5 karakter.');
      return false;
    }
    if (!ageMonths || Number(ageMonths) < 0) {
      setErrorMsg('Umur ternak (bulan) wajib diisi.');
      return false;
    }
    if (!bodyWeightKg || Number(bodyWeightKg) <= 0) {
      setErrorMsg('Bobot badan (kg) wajib diisi.');
      return false;
    }
    return true;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (contactMode === 'other_seller' && !contactSellerId) {
      setErrorMsg('Silakan pilih akun Penjual atau Admin sebagai Contact Person.');
      return;
    }

    setSubmitting(true);
    try {
      const autoDescription = [
        `${titleId.trim()} (${sex}, umur ${ageMonths} bulan, bobot ${bodyWeightKg} kg).`,
        healthSummary.trim() ? `Kesehatan: ${healthSummary.trim()}.` : '',
        reproductiveSummary.trim() ? `Reproduksi: ${reproductiveSummary.trim()}.` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const payload = {
        categorySlug,
        partnerGroupId: selectedGroupId || 'group-sedyo-makmur',
        titleId: titleId.trim(),
        descriptionId: autoDescription.length >= 10 ? autoDescription : `${autoDescription} Ternak sehat Banyurejo.`,
        cattleCode: cattleCode.trim() || titleId.trim().slice(0, 24),
        sex,
        ageMonths: Number(ageMonths),
        bodyWeightKg: Number(bodyWeightKg),
        healthSummary: healthSummary.trim(),
        reproductiveSummary: reproductiveSummary.trim(),
        priceAmount: priceAmount ? Number(priceAmount) : null,
        priceType: priceAmount ? 'negotiable' : 'contact_for_quote',
        contactPersonMode: contactMode,
        contactSellerId: contactMode === 'other_seller' ? contactSellerId : currentSeller?.id || null,
        ownerConsent: true,
        mediaUrls,
      };

      const url = isEdit ? `/api/products/${product.id}` : '/api/products';
      const method = isEdit ? 'PUT' : 'POST';
      const r = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (!r.ok) {
        setErrorMsg(j.error || 'Gagal menyimpan data ternak.');
        return;
      }
      setSuccessMsg(isEdit ? 'Berhasil Memperbarui Data Ternak' : 'Berhasil Menambahkan & Menayangkan Ternak');
    } catch {
      setErrorMsg('Terjadi gangguan koneksi saat menyimpan data ternak.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="max-w-2xl mx-auto space-y-5">
        {/* 3-STEP PROGRESS BAR */}
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="pill pill-green">
              {isEdit ? `EDIT LANGKAH ${step} DARI 3` : `LANGKAH ${step} DARI 3 • TERNAK`}
            </span>
            <span className="text-muted">
              {step === 1 ? 'Data Utama' : step === 2 ? 'Riwayat Kesehatan' : 'Foto, Harga & Kontak'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`h-1.5 rounded-full transition-colors ${n <= step ? 'bg-forest-800' : 'bg-line'}`}
              />
            ))}
          </div>
        </div>

        {/* STEP 1/3 — DATA UTAMA TERNAK */}
        {step === 1 && (
          <div className="card p-5 sm:p-7 space-y-5">
            <div>
              <h2 className="h2 text-forest-900">{isEdit ? 'Edit Data Utama Ternak' : 'Data Utama Ternak'}</h2>
              <p className="text-xs sm:text-sm text-muted mt-1">
                Parameter ini otomatis digunakan untuk filter ternak di halaman katalog produk.
              </p>
            </div>

            <div className="field">
              <label className="label">Jenis Ternak *</label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['pedet-sapi', 'Pedet'],
                    ['pejantan-sapi', 'Pejantan'],
                    ['indukan-sapi', 'Indukan'],
                  ] as const
                ).map(([slug, label]) => (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => setCategorySlug(slug)}
                    className={`rounded-xl py-2.5 text-xs sm:text-sm font-bold border transition ${
                      categorySlug === slug
                        ? 'bg-forest-800 text-white border-forest-800'
                        : 'bg-ivory text-ink border-line hover:border-forest-700/40'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="label">Identitas Ternak *</label>
              <input
                className="input"
                value={titleId}
                onChange={(e) => setTitleId(e.target.value)}
                placeholder="Contoh: Pedet Limousin Cross #SM-2026-014"
                required
                minLength={5}
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div className="field">
                <label className="label">Umur (Bulan) *</label>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={240}
                  value={ageMonths}
                  onChange={(e) => setAgeMonths(e.target.value)}
                  placeholder="Contoh: 7"
                  required
                />
              </div>
              <div className="field">
                <label className="label">Bobot Badan (kg) *</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  step="0.5"
                  value={bodyWeightKg}
                  onChange={(e) => setBodyWeightKg(e.target.value)}
                  placeholder="Contoh: 145"
                  required
                />
              </div>
            </div>

            <div className="field">
              <label className="label">Jenis Kelamin *</label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['Jantan', 'Betina'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setSex(g)}
                    className={`rounded-xl py-2.5 text-sm font-bold border transition ${
                      sex === g
                        ? 'bg-forest-800 text-white border-forest-800'
                        : 'bg-ivory text-ink border-line hover:border-forest-700/40'
                    }`}
                  >
                    {g === 'Jantan' ? '♂ Jantan' : '♀ Betina'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  if (validateStep1()) setStep(2);
                }}
                className="btn btn-primary w-full sm:w-auto"
              >
                Lanjut: Riwayat Kesehatan <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2/3 — RIWAYAT KESEHATAN & REPRODUKSI (OPSIONAL) */}
        {step === 2 && (
          <div className="card p-5 sm:p-7 space-y-5">
            <div>
              <h2 className="h2 text-forest-900">
                {isEdit ? 'Edit Riwayat Kesehatan' : 'Riwayat Kesehatan & Reproduksi'}
              </h2>
              <p className="text-xs sm:text-sm text-muted mt-1">
                Opsional — tingkatkan kepercayaan pembeli dengan catatan kesehatan ringkas.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-forest-700 inline-flex items-center gap-1.5">
                <Sparkles size={13} /> Pilihan cepat (ketuk untuk menambahkan):
              </div>
              <div className="flex flex-wrap gap-2">
                {QUICK_HEALTH_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => appendHealthChip(chip)}
                    className="pill pill-green hover:brightness-95 transition"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="label">Catatan Kesehatan (Opsional)</label>
              <textarea
                className="input min-h-[100px]"
                value={healthSummary}
                onChange={(e) => setHealthSummary(e.target.value)}
                placeholder="Contoh: Sehat, sudah diberi obat cacing dan vaksinasi PMK..."
              />
            </div>

            <div className="field">
              <label className="label">Catatan Reproduksi / Indukan (Opsional)</label>
              <textarea
                className="input min-h-[84px]"
                value={reproductiveSummary}
                onChange={(e) => setReproductiveSummary(e.target.value)}
                placeholder="Contoh: Indukan sehat dengan riwayat kelahiran normal..."
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button type="button" onClick={() => setStep(1)} className="btn btn-outline">
                <ChevronLeft size={16} /> Kembali
              </button>
              <button type="button" onClick={() => setStep(3)} className="btn btn-primary">
                Lanjut: Foto &amp; Harga <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3/3 — FOTO, HARGA PENAWARAN & KONTAK */}
        {step === 3 && (
          <div className="card p-5 sm:p-7 space-y-5">
            <div>
              <h2 className="h2 text-forest-900">
                {isEdit ? 'Edit Foto Ternak & Harga Penawaran' : 'Foto Ternak & Harga Penawaran'}
              </h2>
              <p className="text-xs sm:text-sm text-muted mt-1">
                Unggah foto aktual ternak (tampil di bawah kotak unggah) dan tentukan harga penawaran.
              </p>
            </div>

            {/* ALWAYS-VISIBLE PHOTO UPLOAD DROPZONE + PREVIEW GRID BELOW */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="label">Foto Ternak</label>
                <span className="pill pill-green">{mediaUrls.length}/5 Foto • Auto-WebP</span>
              </div>

              <label className="block rounded-2xl border-2 border-dashed border-forest-700/50 bg-ivory hover:bg-forest-50 transition p-6 text-center cursor-pointer">
                <UploadCloud size={26} className="mx-auto text-forest-800" />
                <div className="font-extrabold text-sm text-forest-900 mt-2">
                  {uploading ? 'Mengompresi & Mengunggah Foto...' : 'Ambil Foto / Pilih Galeri'}
                </div>
                <div className="text-xs text-muted mt-1">Maks 5 foto • Otomatis dikompres ≤ 800 KB</div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={uploading}
                  className="hidden"
                  onChange={(e) => handlePhotoUpload(e.target.files)}
                />
              </label>

              {mediaUrls.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {mediaUrls.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative rounded-xl overflow-hidden border border-line aspect-[4/3] bg-ivory"
                    >
                      <img src={url} alt={`Foto ternak ${idx + 1}`} className="w-full h-full object-cover" />
                      {idx === 0 && (
                        <span className="absolute top-1.5 left-1.5 rounded-md bg-forest-900/90 text-white text-[9px] font-extrabold px-1.5 py-0.5">
                          UTAMA
                        </span>
                      )}
                      <button
                        type="button"
                        aria-label="Hapus foto"
                        onClick={() => setDeletePhotoIdx(idx)}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-ink/80 hover:bg-red-700 text-white grid place-items-center transition"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* HARGA PENAWARAN */}
            <div className="field">
              <label className="label">Harga Penawaran (IDR, Opsional)</label>
              <input
                className="input"
                type="number"
                min={0}
                value={priceAmount}
                onChange={(e) => setPriceAmount(e.target.value)}
                placeholder="Kosongkan untuk menampilkan 'Hubungi untuk harga'"
              />
            </div>

            {/* CONTACT PERSON CARD (FIGMA M6d / A4b-4) */}
            <div className="rounded-2xl bg-forest-100/70 border border-emerald-200 p-4 space-y-3">
              <div className="font-extrabold text-xs uppercase tracking-wider text-forest-900">
                {isAdminActor ? 'Kontak Akun Penjual / Admin (Wajib)' : 'Kontak Penanggung Jawab Listing'}
              </div>

              <div className="text-sm font-extrabold text-ink">
                {contactMode === 'other_seller'
                  ? contactLabel || 'Belum dipilih — silakan cari akun penjual / admin'
                  : `${currentSeller?.displayName || 'Akun Anda'} • ${currentSeller?.whatsappNumber || 'WA dari Profil'}`}
              </div>

              <p className="text-xs text-muted">
                {isAdminActor
                  ? 'Pilih akun peternak pemilik sapi atau akun Admin FKH UGM sebagai kontak listing ini.'
                  : 'Perubahan nama/nomor WA di profil akun otomatis memperbarui kontak pada seluruh listing terkait.'}
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setContactMode('other_seller');
                    setPickerOpen(true);
                  }}
                  className="btn btn-outline bg-white !min-h-[38px] !py-1.5 !px-3.5 text-xs flex-1 justify-between"
                >
                  <span className="inline-flex items-center gap-2">
                    <Users size={14} />
                    {isAdminActor ? 'Cari Akun Penjual / Admin' : 'Gunakan Kontak Peternak / Admin Lain'}
                  </span>
                  <span className="text-forest-700">Cari →</span>
                </button>
                {!isAdminActor && contactMode === 'other_seller' && (
                  <button
                    type="button"
                    onClick={() => {
                      setContactMode('self');
                      setContactSellerId('');
                      setContactLabel('');
                    }}
                    className="btn btn-outline bg-white !min-h-[38px] !py-1.5 !px-3 text-xs"
                  >
                    Pakai Akun Sendiri
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button type="button" onClick={() => setStep(2)} className="btn btn-outline">
                <ChevronLeft size={16} /> Kembali
              </button>
              <button type="submit" disabled={submitting} className="btn btn-primary">
                <Check size={16} /> {isEdit ? 'Simpan & Perbarui' : 'Terbitkan Ternak'}
              </button>
            </div>
          </div>
        )}
      </form>

      {/* CONTACT PICKER OVERLAY (FIGMA M6e / D6d / A4d / DA4d) */}
      {pickerOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Cari Akun Penjual atau Admin">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-line shadow-2xl p-5 sm:p-6 space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-lg text-forest-900">Cari Akun Penjual / Admin</h3>
                <p className="text-xs text-muted mt-0.5">
                  Pilih akun dari Sedyo Makmur, Sedyo Manunggal, atau Tim Admin FKH UGM.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="p-2 rounded-xl border border-line text-muted hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="input !pl-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama penjual, admin, atau kelompok..."
                autoFocus
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'Semua'],
                  ['sedyo-makmur', 'Sedyo Makmur'],
                  ['sedyo-manunggal', 'Sedyo Manunggal'],
                  ['admin', 'Admin'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setGroupFilter(k)}
                  className={`pill ${groupFilter === k ? 'bg-forest-800 text-white' : 'bg-ivory text-muted border border-line'}`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {searching ? (
                <div className="py-8 text-center text-xs text-muted">Mencari akun di database...</div>
              ) : filteredContacts.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted">Tidak ditemukan akun aktif yang cocok.</div>
              ) : (
                filteredContacts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!c.hasWhatsapp}
                    onClick={() => {
                      setContactSellerId(c.id);
                      setContactLabel(`${c.displayName} • ${c.partnerGroupName} (${c.whatsappMasked || 'WA Aktif'})`);
                      if (c.partnerGroupId) setSelectedGroupId(c.partnerGroupId);
                      setPickerOpen(false);
                    }}
                    className="w-full text-left rounded-xl border border-line p-3.5 hover:border-forest-700 hover:bg-forest-50 transition flex items-center justify-between gap-3 disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-forest-900 truncate">{c.displayName}</span>
                        {c.role && c.role !== 'seller' && (
                          <span className="pill pill-yellow !text-[10px] !py-0.5 !px-2">{c.roleLabel || 'Admin'}</span>
                        )}
                      </div>
                      <div className="text-xs text-muted mt-0.5 truncate">
                        {c.partnerGroupName} • {c.hasWhatsapp ? c.whatsappMasked : 'Belum ada WA'}
                      </div>
                    </div>
                    <span className={`pill shrink-0 ${c.hasWhatsapp ? 'bg-forest-800 text-white' : 'pill-gray'}`}>
                      {c.hasWhatsapp ? 'Pilih' : 'Tanpa WA'}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM DELETE PHOTO MODAL (FIGMA M_Modal / D_Modal) */}
      <ConfirmModal
        open={deletePhotoIdx !== null}
        title="Hapus Foto Ini?"
        description="Foto yang dihapus tidak akan ditampilkan pada katalog produk. Anda masih bisa mengunggah foto pengganti."
        confirmLabel="Ya, Hapus Foto"
        danger
        onCancel={() => setDeletePhotoIdx(null)}
        onConfirm={() => {
          if (deletePhotoIdx !== null) {
            setMediaUrls((prev) => prev.filter((_, i) => i !== deletePhotoIdx));
          }
          setDeletePhotoIdx(null);
        }}
      />

      {/* LOADING, SUCCESS & ERROR MODALS */}
      <LoadingModal
        open={submitting}
        label={isEdit ? 'Menyimpan perubahan ternak...' : 'Menerbitkan ternak ke katalog...'}
      />
      <SuccessModal
        open={Boolean(successMsg)}
        title={successMsg}
        message="Listing ternak langsung tayang di katalog publik sedyofarm."
        onClose={() => {
          setSuccessMsg('');
          const dest = isAdminActor ? '/admin/reviews' : '/seller/products';
          triggerNavigationSkeleton(dest);
          router.push(dest);
          router.refresh();
        }}
      />
      <ErrorModal open={Boolean(errorMsg)} message={errorMsg} onClose={() => setErrorMsg('')} />
    </>
  );
}
