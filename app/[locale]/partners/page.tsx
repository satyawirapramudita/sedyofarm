import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import SiteHeader from '@/components/site-header';
import SiteFooter from '@/components/site-footer';
import { isCmsPageVisible } from '@/lib/queries';
import { getSiteImages } from '@/lib/site-images';
import { ArrowRight, MapPin, Users, CalendarDays, Building2, ExternalLink } from 'lucide-react';

export const revalidate = 60;

/**
 * Public Kolaborator page — 1:1 with Figma "Public / Kolaborator" (Desktop & Mobile).
 * Features:
 * - Full-bleed dark photo hero banner
 * - Alternating 2-column editorial sections for Sedyo Makmur (Nglengsi Wetan)
 *   and Sedyo Manunggal (Nglengsi Kulon) with 3 highlight cards each
 * - Institutional partner footer band (Pemerintah Kalurahan Banyurejo & FKH UGM)
 */
export default async function Partners({ params }: { params: Promise<{ locale: string }> }) {
  if (!(await isCmsPageVisible('partners'))) notFound();
  const { locale } = await params;
  const siteImg = await getSiteImages();

  const collaborators = [
    {
      slug: 'sedyo-makmur',
      badge: 'Kelompok Ternak Mitra • Pembibitan & Pedet',
      name: 'Kelompok Ternak Sedyo Makmur',
      location: 'Padukuhan Nglengsi Wetan, Kalurahan Banyurejo, Kapanewon Tempel, Sleman',
      members: '24 Anggota Peternak',
      since: 'Aktif sejak 2019',
      p1: 'Kelompok ternak yang berfokus pada pemeliharaan induk sapi, manajemen kesehatan reproduksi, dan pembibitan hingga menghasilkan pedet berkualitas.',
      p2: 'Bersama tim Aksara Peduli FKH UGM, kelompok ini melaksanakan pengobatan masal sapi, pemeriksaan dini & kebuntingan, pencatatan riwayat ternak, serta pemasaran digital produk pedet.',
      cta: 'Lihat Produk Sedyo Makmur',
      mapsUrl: 'https://maps.app.goo.gl/iKLAETP3N8XUjnfo7',
      img: siteImg['partners.sedyoMakmur'],
      alt: 'Anggota Kelompok Ternak Sedyo Makmur bersama tim Aksara Peduli FKH UGM',
      reverse: false,
      softBg: false,
      highlights: [
        {
          label: 'FOKUS USAHA',
          text: 'Pemeliharaan induk sapi dan pembibitan pedet unggul secara terpantau di kandang Nglengsi Wetan.',
        },
        {
          label: 'PROGRAM BERSAMA AKSARA',
          text: 'Pengobatan masal sapi, pemeriksaan kebuntingan, pencatatan kesehatan ternak, dan penguatan pemasaran.',
        },
        {
          label: 'PRODUK & INOVASI TERKAIT',
          text: 'Pedet Sapi berkualitas & penerapan Tali Medis Penanganan Distokia (Paten IDP000089008 B).',
        },
      ],
    },
    {
      slug: 'sedyo-manunggal',
      badge: 'Kelompok Ternak Mitra • Pemeliharaan & Penggemukan',
      name: 'Kelompok Ternak Sedyo Manunggal',
      location: 'Padukuhan Nglengsi Kulon, Kalurahan Banyurejo, Kapanewon Tempel, Sleman',
      members: '30 Anggota Peternak',
      since: 'Aktif sejak 2020',
      p1: 'Kelompok ternak yang berfokus pada pemeliharaan dan penggemukan sapi potong berbasis efisiensi pakan serta pengelolaan kandang kelompok.',
      p2: 'Kolaborasi bersama FKH UGM mencakup pelatihan formulasi pakan complete feed, evaluasi pertambahan bobot badan, penguatan administrasi kelompok, hingga penerapan alat deteksi estrus dini.',
      cta: 'Lihat Produk Sedyo Manunggal',
      mapsUrl: 'https://maps.app.goo.gl/GTEtu3hQAQMfJezC8',
      img: siteImg['partners.sedyoManunggal'],
      alt: 'Anggota Kelompok Ternak Sedyo Manunggal di kandang Padukuhan Nglengsi Kulon',
      reverse: true,
      softBg: true,
      highlights: [
        {
          label: 'FOKUS USAHA',
          text: 'Pemeliharaan dan penggemukan sapi potong berbasis manajemen kandang bersama di Nglengsi Kulon.',
        },
        {
          label: 'PROGRAM BERSAMA AKSARA',
          text: 'Pelatihan formulasi complete feed, pemantauan kesehatan ternak, dan penguatan kapasitas usaha peternak.',
        },
        {
          label: 'PRODUK & INOVASI TERKAIT',
          text: 'Complete Feed Sapi Potong & Alat Bantu Deteksi Estrus / IB (Paten Sederhana IDS000008279).',
        },
      ],
    },
  ];

  return (
    <>
      <SiteHeader locale={locale} />
      <main>
        {/* 1. HERO BANNER (DARK OVERLAY WITH REAL AKSARA PHOTO) */}
        <section className="relative overflow-hidden bg-forest-900 text-white">
          <div className="relative min-h-[300px] sm:min-h-[340px] flex items-center">
            <Image
              src={siteImg['partners.hero']}
              alt="Kelompok Ternak Mitra di Kalurahan Banyurejo"
              fill
              priority
              sizes="100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-forest-950/90 via-forest-900/75 to-forest-900/50" />
            <div className="container-page relative z-10 py-14 sm:py-16">
              <div className="text-[11px] font-extrabold tracking-widest uppercase text-harvest">
                KOLABORATOR PROGRAM • AKSARA PEDULI FKH UGM
              </div>
              <h1 className="display mt-2 max-w-3xl">Kelompok Ternak Mitra di Kalurahan Banyurejo.</h1>
              <p className="text-white/85 text-sm sm:text-base max-w-2xl mt-4">
                Kolaborasi pemberdayaan antara Fakultas Kedokteran Hewan UGM dan dua kelompok ternak mitra di Banyurejo
                untuk meningkatkan kesehatan ternak, efisiensi pakan, dan akses pemasaran digital.
              </p>
            </div>
          </div>
        </section>

        {/* 2. ALTERNATING EDITORIAL SECTIONS FOR BOTH COLLABORATORS */}
        {collaborators.map((c) => (
          <section key={c.slug} className={`section ${c.softBg ? 'section-soft' : 'bg-white'}`}>
            <div className="container space-y-8">
              <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                {/* Text Column */}
                <div className={`lg:col-span-6 space-y-4 ${c.reverse ? 'lg:order-2' : 'lg:order-1'}`}>
                  <span className="pill pill-green">{c.badge}</span>
                  <h2 className="h2 text-forest-900">{c.name}</h2>

                  {/* Mobile-only photo directly below collaborator name */}
                  <div className="lg:hidden relative aspect-[16/10] rounded-2xl overflow-hidden border border-line shadow-sm bg-ivory">
                    <Image
                      src={c.img}
                      alt={c.alt}
                      fill
                      sizes="100vw"
                      className="object-cover"
                    />
                  </div>

                  <div className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-forest-700">
                    <MapPin size={16} className="shrink-0 mt-0.5" />
                    <span>{c.location}</span>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs text-muted font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Users size={14} /> {c.members}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays size={14} /> {c.since}
                    </span>
                  </div>
                  <p className="text-sm text-muted leading-relaxed">{c.p1}</p>
                  <p className="text-sm text-muted leading-relaxed">{c.p2}</p>
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <Link href={`/${locale}/products?group=${c.slug}`} className="btn btn-primary">
                      {c.cta} <ArrowRight size={16} />
                    </Link>
                    <a
                      href={c.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline"
                    >
                      <MapPin size={16} /> Lihat di Maps <ExternalLink size={14} />
                    </a>
                  </div>
                </div>

                {/* Desktop Photo Column */}
                <div className={`hidden lg:block lg:col-span-6 ${c.reverse ? 'lg:order-1' : 'lg:order-2'}`}>
                  <div className="relative aspect-[16/10] rounded-2xl overflow-hidden border border-line shadow-sm bg-ivory">
                    <Image
                      src={c.img}
                      alt={c.alt}
                      fill
                      sizes="50vw"
                      className="object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* 3 Highlight Cards */}
              <div className="grid sm:grid-cols-3 gap-4 sm:gap-5">
                {c.highlights.map((h) => (
                  <div
                    key={h.label}
                    className={`rounded-2xl border border-line p-5 ${c.softBg ? 'bg-white' : 'bg-ivory/60'}`}
                  >
                    <div className="text-[10px] font-extrabold tracking-widest uppercase text-forest-700">
                      {h.label}
                    </div>
                    <p className="text-xs sm:text-sm text-muted mt-2 leading-relaxed">{h.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ))}

        {/* 3. INSTITUTIONAL PARTNER BAR */}
        <section className="py-8 bg-white border-t border-line">
          <div className="container">
            <div className="rounded-2xl border border-line bg-ivory/70 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-forest-900 text-harvest grid place-items-center shrink-0">
                  <Building2 size={20} />
                </div>
                <div>
                  <div className="font-extrabold text-sm sm:text-base text-forest-900">
                    Mitra Kelembagaan: Pemerintah Kalurahan Banyurejo &amp; FKH UGM
                  </div>
                  <div className="text-xs text-muted mt-0.5">
                    Dukungan koordinasi wilayah, pendampingan kesehatan hewan, dan keberlanjutan program Aksara Peduli.
                  </div>
                </div>
              </div>
              <Link href={`/${locale}/activities`} className="btn btn-outline !min-h-[40px] !py-2 text-xs">
                Lihat Kegiatan Lapangan <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
