import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, ArrowUpRight, BadgeCheck, Microscope, Users, Target, Handshake, Camera, MapPin } from 'lucide-react';
import SiteHeader from '@/components/site-header';
import SiteFooter from '@/components/site-footer';
import { getDb } from '@/lib/db';
import { getPublicPageVisibility } from '@/lib/queries';
import { getSiteImages } from '@/lib/site-images';

export const revalidate = 60;

/**
 * Public Home Page — Aksara Peduli FKH UGM
 * Showcases Aksara's four core pillars: Tujuan, Tim, Riset, and Kolaborasi,
 * with direct entry points to Kolaborator, Kegiatan, and Produk.
 */
export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const en = locale === 'en';
  const db = getDb();

  const [visibility, siteImg] = await Promise.all([getPublicPageVisibility(), getSiteImages()]);

  if (!visibility.home) {
    const quickCards = [
      {
        title: 'Katalog Produk & Ternak',
        desc: 'Lihat pakan complete feed, inovasi FKH UGM, serta pedet, pejantan, dan indukan siap jual.',
        href: `/${locale}/products`,
        cta: 'Buka Produk',
        show: true,
      },
      {
        title: 'Kolaborator Mitra',
        desc: 'Kenali Kelompok Ternak Sedyo Makmur (Nglengsi Wetan) & Sedyo Manunggal (Nglengsi Kulon).',
        href: `/${locale}/partners`,
        cta: 'Lihat Kolaborator',
        show: visibility.partners,
      },
      {
        title: 'Dokumentasi Kegiatan',
        desc: 'Ikuti perkembangan pelatihan, pengobatan masal, dan pendampingan lapangan FKH UGM.',
        href: `/${locale}/activities`,
        cta: 'Lihat Kegiatan',
        show: visibility.activities,
      },
    ].filter((c) => c.show);

    return (
      <>
        <SiteHeader locale={locale} />
        <main>
          <section className="bg-forest-900 text-white py-20">
            <div className="container max-w-3xl space-y-5">
              <span className="pill bg-harvest text-forest-900">SEDYOFARM</span>
              <h1 className="display">Selamat Datang di Pusat Informasi Peternakan Banyurejo.</h1>
              <p className="text-white/85 text-lg">
                Kolaborasi Aksara Peduli FKH UGM bersama Kelompok Ternak Sedyo Makmur (Nglengsi Wetan) &amp; Sedyo
                Manunggal (Nglengsi Kulon). Jelajahi katalog produk dan informasi terkini kami.
              </p>
              <div className="pt-2">
                <Link href={`/${locale}/products`} className="btn btn-yellow">
                  Jelajahi Katalog Produk <ArrowRight size={17} />
                </Link>
              </div>
            </div>
          </section>
          <section className="section">
            <div className="container">
              <div className="eyebrow mb-4">AKSES CEPAT</div>
              <div className={`grid gap-5 ${quickCards.length === 1 ? 'md:grid-cols-1 max-w-md' : quickCards.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
                {quickCards.map((c) => (
                  <Link key={c.title} href={c.href} className="card card-hover p-6 flex flex-col justify-between">
                    <div>
                      <h2 className="h3 text-forest-900">{c.title}</h2>
                      <p className="text-sm text-muted mt-2">{c.desc}</p>
                    </div>
                    <div className="mt-4 inline-flex items-center gap-1.5 font-extrabold text-sm text-forest-700">
                      {c.cta} <ArrowRight size={15} />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        </main>
        <SiteFooter locale={locale} />
      </>
    );
  }
  const teamMembers = (await db
    .prepare(`SELECT id, full_name, role_id, discipline FROM team_members WHERE publication_consent=1 ORDER BY sort_order LIMIT 4`)
    .all()) as { id: string; full_name: string; role_id: string; discipline: string }[];

  const productShortcuts = [
    {
      title: 'Pedet / Sapi Berkualitas',
      sublabel: 'Kelompok Ternak Sedyo Makmur',
      desc: 'Pedet dan sapi hasil pembibitan terpantau kesehatan serta manajemen reproduksinya oleh tim FKH UGM.',
      href: `/${locale}/products?category=pedet-sapi`,
      tag: 'Tersedia • Ternak',
      pillClass: 'pill-green',
      img: siteImg['home.featuredPedet'],
      meta: 'Nglengsi Wetan',
    },
    {
      title: 'Complete Feed Sapi Potong',
      sublabel: 'Kelompok Ternak Sedyo Manunggal',
      desc: 'Formulasi pakan lengkap bernutrisi seimbang untuk mendukung penggemukan dan efisiensi pakan harian.',
      href: `/${locale}/products?category=complete-feed`,
      tag: 'Pakan Ternak',
      pillClass: 'pill-green',
      img: siteImg['home.featuredFeed'],
      meta: 'Nglengsi Kulon',
    },
    {
      title: 'Tali Medis Penanganan Distokia',
      sublabel: 'Inovasi FKH UGM • Paten IDP000089008 B',
      desc: 'Alat bantu penanganan kasus kesulitan melahirkan (distokia) pada sapi untuk membantu keselamatan induk dan pedet.',
      href: `/${locale}/products?category=tali-medis`,
      tag: 'Showcase Penelitian',
      pillClass: 'pill-yellow',
      img: siteImg['home.featuredTali'],
      meta: 'Teknologi Veteriner',
    },
    {
      title: 'Alat Bantu Deteksi Estrus & IB',
      sublabel: 'Inovasi FKH UGM • Paten IDS000008279',
      desc: 'Perangkat kamera & monitor visualisasi organ reproduksi guna mendukung akurasi deteksi birahi dan inseminasi buatan.',
      href: `/${locale}/products?category=alat-deteksi-estrus-ib`,
      tag: 'Showcase Penelitian',
      pillClass: 'pill-yellow',
      img: siteImg['home.featuredInseminator'],
      meta: 'Teknologi Veteriner',
    },
  ];

  return (
    <>
      <SiteHeader locale={locale} />
      <main>
        {/* 1. HERO — AKSARA PEDULI */}
        <section className="relative overflow-hidden bg-forest-900 text-white">
          <div className="relative min-h-[480px] sm:min-h-[540px] flex items-center">
            <Image
              src={siteImg['home.hero']}
              alt="Aksara Peduli FKH UGM di Kalurahan Banyurejo"
              fill
              priority
              sizes="100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-forest-950/90 via-forest-900/75 to-forest-900/50" />
            <div className="container-page relative z-10 py-16 sm:py-20 grid lg:grid-cols-12 gap-10 items-end">
              <div className="lg:col-span-8">
                <span className="pill bg-harvest text-forest-900 mb-6">
                  AKSARA PEDULI • FKH UGM • BANYUREJO, SLEMAN
                </span>
                <h1 className="display max-w-4xl">
                  {en
                    ? 'Aksara Peduli: Veterinary Research & Community Collaboration.'
                    : 'Aksara Peduli: Kolaborasi Riset Veteriner untuk Kemandirian Peternak Banyurejo.'}
                </h1>
                <p className="text-white/85 text-lg max-w-2xl mt-6">
                  {en
                    ? 'Uniting FKH UGM faculty, students, and local livestock groups (Sedyo Makmur & Sedyo Manunggal) through applied research, field mentoring, and digital product visibility.'
                    : 'Menyatukan tim dosen dan mahasiswa FKH UGM bersama Kelompok Ternak Sedyo Makmur & Sedyo Manunggal melalui riset terapan, pendampingan lapangan, dan etalase produk digital.'}
                </p>
                <div className="flex flex-wrap gap-3 mt-8">
                  <Link href={`/${locale}/products`} className="btn btn-yellow">
                    {en ? 'Explore Products' : 'Lihat Produk'} <ArrowRight size={17} />
                  </Link>
                  <Link href={`/${locale}/partners`} className="btn bg-white text-forest-900">
                    {en ? 'Meet Collaborators' : 'Kenali Kolaborator'}
                  </Link>
                </div>
              </div>
              <div className="lg:col-span-4 lg:justify-self-end">
                <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-5 max-w-sm">
                  <div className="flex items-center gap-3">
                    <div className="icon-tile">
                      <Microscope />
                    </div>
                    <div>
                      <div className="font-extrabold">Aksara Peduli • FKH UGM</div>
                      <div className="text-xs text-white/70">
                        {en ? 'Team • Purpose • Research • Collaboration' : 'Tim • Tujuan • Riset • Kolaborasi'}
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-white/80 mt-4">
                    {en
                      ? 'Built for public transparency, research dissemination, and direct market access for local farmers.'
                      : 'Dirancang untuk transparansi informasi publik, diseminasi riset, dan akses pasar langsung bagi peternak.'}
                  </p>
                  <Link
                    href={`/${locale}/activities`}
                    className="inline-flex items-center gap-2 text-sm font-extrabold text-harvest mt-4"
                  >
                    Lihat dokumentasi kegiatan <ArrowUpRight size={15} />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* IMPACT STRIP KUNING EMAS (3 PILAR UTAMA — SESUAI FIGMA) */}
        <section className="bg-harvest py-5 sm:py-6 border-b border-line">
          <div className="container grid sm:grid-cols-3 gap-3 sm:gap-5">
            {[
              {
                icon: <Microscope size={19} />,
                title: 'Teknologi Reproduksi',
                desc: 'Hilirisasi riset FKH UGM untuk efisiensi sapi rakyat',
              },
              {
                icon: <Users size={19} />,
                title: 'Pemberdayaan Kelompok',
                desc: 'Pelatihan, pengobatan masal, dan kaderisasi peternak',
              },
              {
                icon: <Handshake size={19} />,
                title: 'Penguatan Usaha',
                desc: 'Manajemen kelompok dan pemasaran digital produk',
              },
            ].map((p) => (
              <div
                key={p.title}
                className="bg-white/95 rounded-2xl px-4 py-3.5 flex items-center gap-3.5 shadow-sm"
              >
                <div className="w-10 h-10 rounded-xl bg-forest-900 text-harvest grid place-items-center shrink-0">
                  {p.icon}
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-sm text-forest-900 leading-tight">{p.title}</div>
                  <div className="text-xs text-muted mt-0.5 leading-snug">{p.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 2. TUJUAN AKSARA & KONTRIBUSI SDGs */}
        <section className="section">
          <div className="container space-y-10">
            <div className="grid lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6">
                <div className="eyebrow">KONTEKS &amp; TUJUAN PROGRAM</div>
                <h2 className="h2 text-forest-900 mt-3">
                  Menjembatani riset kampus dengan keberlanjutan peternakan rakyat.
                </h2>
                <p className="text-sm text-muted mt-4">
                  Program Aksara Peduli FKH UGM hadir di Kalurahan Banyurejo untuk mendampingi kesehatan ternak,
                  menerapkan teknologi tepat guna, serta memperkuat kapasitas pemasaran kelompok peternak. Website ini
                  berfokus pada informasi publik dan pemasaran produk; bukan pengganti rekam medis klinis dokter hewan.
                </p>
              </div>

              {/* KARTU SDGs (17-Color SDG Wheel + SDG 2 & SDG 8) */}
              <div className="lg:col-span-6 card p-5 sm:p-6 bg-ivory/70 border border-line space-y-4">
                <div className="flex items-center gap-3">
                  <svg
                    width="34"
                    height="34"
                    viewBox="0 0 36 36"
                    aria-label="Logo Tujuan Pembangunan Berkelanjutan (SDGs)"
                    className="shrink-0"
                  >
                    {[
                      '#E5243B', '#DDA63A', '#4C9F38', '#C5192D', '#FF3A21',
                      '#26BDE2', '#FCC30B', '#A21942', '#FD6925', '#DD1367',
                      '#FD9D24', '#BF8B2E', '#3F7E44', '#0A97D9', '#56C02B',
                      '#00689D', '#19486A',
                    ].map((color, idx) => {
                      const a1 = (idx * 360) / 17 - 90;
                      const a2 = ((idx + 1) * 360) / 17 - 90;
                      const r1 = 16;
                      const r2 = 9;
                      const rad = (deg: number) => (deg * Math.PI) / 180;
                      const x1 = 18 + r1 * Math.cos(rad(a1));
                      const y1 = 18 + r1 * Math.sin(rad(a1));
                      const x2 = 18 + r1 * Math.cos(rad(a2));
                      const y2 = 18 + r1 * Math.sin(rad(a2));
                      const x3 = 18 + r2 * Math.cos(rad(a2));
                      const y3 = 18 + r2 * Math.sin(rad(a2));
                      const x4 = 18 + r2 * Math.cos(rad(a1));
                      const y4 = 18 + r2 * Math.sin(rad(a1));
                      return (
                        <path
                          key={color}
                          d={`M ${x1} ${y1} A ${r1} ${r1} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${r2} ${r2} 0 0 0 ${x4} ${y4} Z`}
                          fill={color}
                        />
                      );
                    })}
                    <circle cx="18" cy="18" r="7.5" fill="#FFFFFF" />
                  </svg>
                  <div>
                    <div className="font-extrabold text-sm text-forest-900">
                      Tujuan Pembangunan Berkelanjutan (SDGs)
                    </div>
                    <div className="text-[11px] text-muted">
                      Kontribusi riset &amp; pemberdayaan peternak rakyat FKH UGM
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white border border-line p-4 flex items-start gap-3">
                    <div
                      className="w-11 h-11 rounded-lg shrink-0 grid place-items-center text-white font-extrabold text-sm leading-none"
                      style={{ backgroundColor: '#DDA63A' }}
                    >
                      <span>2</span>
                    </div>
                    <div>
                      <div className="font-extrabold text-xs text-forest-900">SDG 2 — Tanpa Kelaparan</div>
                      <p className="text-[11px] text-muted mt-1 leading-relaxed">
                        Ketahanan pangan dan peningkatan produktivitas produsen pangan skala kecil.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-white border border-line p-4 flex items-start gap-3">
                    <div
                      className="w-11 h-11 rounded-lg shrink-0 grid place-items-center text-white font-extrabold text-sm leading-none"
                      style={{ backgroundColor: '#A21942' }}
                    >
                      <span>8</span>
                    </div>
                    <div>
                      <div className="font-extrabold text-xs text-forest-900">SDG 8 — Pekerjaan Layak</div>
                      <p className="text-[11px] text-muted mt-1 leading-relaxed">
                        Pekerjaan layak, kegiatan produktif, dan penguatan kapasitas usaha kelompok ternak.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-5">
              {[
                {
                  icon: <Target size={22} />,
                  title: 'Produktivitas Ternak',
                  desc: 'Meningkatkan efisiensi pembibitan, kesehatan pedet, dan manajemen pakan ruminansia.',
                },
                {
                  icon: <Microscope size={22} />,
                  title: 'Inovasi Tepat Guna',
                  desc: 'Menghadirkan teknologi paten FKH UGM (Inseminator & Tali Medis) yang relevan di lapangan.',
                },
                {
                  icon: <BadgeCheck size={22} />,
                  title: 'Akses Pasar Langsung',
                  desc: 'Menghubungkan calon pembeli langsung ke peternak melalui katalog transparan.',
                },
              ].map((item) => (
                <div key={item.title} className="surface p-5">
                  <div className="icon-tile mb-4">{item.icon}</div>
                  <h3 className="font-extrabold text-forest-900">{item.title}</h3>
                  <p className="text-sm text-muted mt-2">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. KOLABORATOR MITRA (BACKGROUND PHOTO + HERO GRADIENT OVERLAY — 1:1 FIGMA Section/KolaboratorSingkat) */}
        <section className="relative overflow-hidden bg-forest-950 py-14 sm:py-16">
          <Image
            src={siteImg['home.collabBg']}
            alt="Latar belakang kelompok ternak mitra Banyurejo"
            fill
            sizes="100vw"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-forest-950/90 via-forest-900/78 to-forest-900/65" />

          <div className="container relative z-10">
            <div className="flex flex-wrap items-end justify-between gap-5 mb-9">
              <div className="max-w-xl">
                <div className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-harvest">
                  KOLABORATOR PETERNAK BANYUREJO
                </div>
                <h2 className="h2 text-white mt-2">
                  Dua kelompok ternak mitra dengan peran saling melengkapi.
                </h2>
              </div>
              <Link
                href={`/${locale}/partners`}
                className="btn bg-white text-forest-900 hover:bg-ivory !rounded-full shadow-sm"
              >
                Lihat Halaman Kolaborator <ArrowUpRight size={15} />
              </Link>
            </div>

            <div className="grid md:grid-cols-2 gap-6 lg:gap-7">
              {[
                {
                  name: 'Kelompok Ternak Sedyo Makmur',
                  slug: 'sedyo-makmur',
                  badge: 'Pembibitan & Pedet',
                  location: 'Nglengsi Wetan, Banyurejo, Tempel, Sleman',
                  img: siteImg['home.collabSedyoMakmur'],
                  desc: 'Berfokus pada pemeliharaan induk, manajemen reproduksi, serta pembibitan sapi hingga menghasilkan pedet berkualitas.',
                  meta: '24 anggota • Aktif sejak 2019',
                },
                {
                  name: 'Kelompok Ternak Sedyo Manunggal',
                  slug: 'sedyo-manunggal',
                  badge: 'Pemeliharaan & Penggemukan',
                  location: 'Nglengsi Kulon, Banyurejo, Tempel, Sleman',
                  img: siteImg['home.collabSedyoManunggal'],
                  desc: 'Berfokus pada pemeliharaan, formulasi pakan complete feed, dan penggemukan sapi potong berbasis kandang kelompok.',
                  meta: '30 anggota • Aktif sejak 2020',
                },
              ].map((g) => (
                <Link
                  key={g.slug}
                  href={`/${locale}/partners/${g.slug}`}
                  className="bg-white rounded-2xl border border-white/20 shadow-xl overflow-hidden flex flex-col sm:flex-row transition duration-200 hover:-translate-y-0.5"
                >
                  <div className="relative sm:w-[44%] h-48 sm:h-auto sm:min-h-[240px] shrink-0 bg-ivory">
                    <Image
                      src={g.img}
                      alt={`Kolaborator ${g.name}`}
                      fill
                      sizes="(max-width: 640px) 100vw, 28vw"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div>
                      <span className="pill pill-green">{g.badge}</span>
                      <h3 className="h3 text-forest-900 mt-3 leading-snug">{g.name}</h3>
                      <div className="flex items-start gap-1.5 text-[11px] font-medium text-muted mt-1.5">
                        <MapPin size={13} className="shrink-0 mt-0.5 text-forest-700" />
                        <span>{g.location}</span>
                      </div>
                      <p className="text-xs sm:text-sm text-muted mt-2.5 leading-relaxed">{g.desc}</p>
                    </div>
                    <div className="pt-3 border-t border-line/70 flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted font-medium">{g.meta}</span>
                      <span className="inline-flex items-center gap-1 font-extrabold text-forest-800 shrink-0">
                        Selengkapnya <ArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 4. PRODUK & PROGRAM UNGGULAN (BACKGROUND PUTIH, TILE 2x2 DI DESKTOP, SWIPE CAROUSEL DI MOBILE) */}
        <section className="section bg-white border-y border-line/70">
          <div className="container">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-9">
              <div className="max-w-2xl">
                <div className="eyebrow">PRODUK &amp; PROGRAM UNGGULAN</div>
                <h2 className="h2 text-forest-900 mt-2">Empat produk &amp; inovasi dari Banyurejo.</h2>
                <p className="text-sm text-muted mt-2.5 leading-relaxed">
                  Katalog produk ternak, pakan complete feed, serta teknologi tepat guna hasil riset FKH UGM. Klik
                  selengkapnya untuk membuka halaman Produk.
                </p>
              </div>
              <Link href={`/${locale}/products`} className="btn btn-outline !rounded-full">
                Buka Halaman Produk <ArrowUpRight size={15} />
              </Link>
            </div>

            <div className="flex overflow-x-auto snap-x snap-mandatory gap-3.5 pb-3 -mx-4 px-4 no-scrollbar md:mx-0 md:px-0 md:pb-0 md:overflow-visible md:grid md:grid-cols-2 md:gap-6">
              {productShortcuts.map((item) => (
                <Link
                  key={item.title}
                  href={item.href}
                  className="card card-hover overflow-hidden flex flex-col md:flex-row shrink-0 w-[285px] snap-start md:w-auto bg-white"
                >
                  <div className="relative md:w-[42%] h-44 md:h-auto md:min-h-[215px] shrink-0 bg-ivory">
                    <Image
                      src={item.img}
                      alt={item.title}
                      fill
                      sizes="(max-width: 768px) 285px, 24vw"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between gap-4">
                    <div>
                      <span className={`pill ${item.pillClass}`}>{item.tag}</span>
                      <div className="text-[11px] font-semibold text-muted mt-2.5">{item.sublabel}</div>
                      <h3 className="font-extrabold text-forest-900 text-base sm:text-[17px] mt-1 leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-muted mt-2 leading-relaxed line-clamp-3">{item.desc}</p>
                    </div>
                    <div className="pt-3 border-t border-line/70 flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted font-medium">{item.meta}</span>
                      <span className="inline-flex items-center gap-1 font-extrabold text-forest-800">
                        Selengkapnya <ArrowRight size={13} />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs text-muted mt-2 md:hidden">
              <div className="flex items-center gap-1.5">
                <span className="w-5 h-1.5 rounded-full bg-forest-900" />
                <span className="w-1.5 h-1.5 rounded-full bg-line" />
                <span className="w-1.5 h-1.5 rounded-full bg-line" />
                <span className="w-1.5 h-1.5 rounded-full bg-line" />
              </div>
              <span>Geser ke kiri/kanan (4 produk) ↔</span>
            </div>
          </div>
        </section>

        {/* 5. DOKUMENTASI KEGIATAN (KOLASE FOTO LAPANGAN — 1:1 DENGAN FIGMA) */}
        <section className="section section-soft">
          <div className="container">
            <div className="flex flex-wrap items-end justify-between gap-5 mb-9">
              <div className="max-w-2xl">
                <div className="eyebrow">DOKUMENTASI KEGIATAN</div>
                <h2 className="h2 text-forest-900 mt-2">
                  Jejak pendampingan &amp; kolaborasi di lapangan.
                </h2>
                <p className="text-muted mt-3">
                  Momen pengobatan masal ternak, pelatihan pakan, uji teknologi tepat guna, serta diskusi bersama
                  pengurus kelompok di Banyurejo.
                </p>
              </div>
              <Link href={`/${locale}/activities`} className="btn btn-outline">
                <Camera size={16} /> Lihat Dokumentasi Kegiatan <ArrowUpRight size={15} />
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5">
              {[
                {
                  src: siteImg['home.activityGallery1'],
                  caption: 'Pengobatan Masal & Pemeriksaan Sapi',
                },
                {
                  src: siteImg['home.activityGallery2'],
                  caption: 'Pelatihan Pembuatan Complete Feed',
                },
                {
                  src: siteImg['home.activityGallery3'],
                  caption: 'Aplikasi Alat Deteksi Estrus & IB',
                },
                {
                  src: siteImg['home.activityGallery4'],
                  caption: 'Pelatihan SOP Tali Medis Distokia',
                },
                {
                  src: siteImg['home.activityGallery5'],
                  caption: 'Sosialisasi Kesehatan & Reproduksi',
                },
                {
                  src: siteImg['home.activityGallery6'],
                  caption: 'Pemeriksaan Kebuntingan & USG',
                },
              ].map((photo) => (
                <Link
                  key={photo.caption}
                  href={`/${locale}/activities`}
                  className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-line bg-ivory block"
                >
                  <Image
                    src={photo.src}
                    alt={photo.caption}
                    fill
                    sizes="(max-width: 768px) 50vw, 33vw"
                    className="object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-3 sm:p-4">
                    <div className="text-white text-xs sm:text-sm font-bold leading-snug">{photo.caption}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 6. CLOSING CTA (1:1 DENGAN FIGMA) */}
        <section className="section bg-white">
          <div className="container">
            <div className="rounded-3xl bg-forest-900 text-white p-8 sm:p-12 lg:p-14 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
              <div className="max-w-2xl space-y-3">
                <span className="pill bg-harvest text-forest-900">AKSARA PEDULI • FKH UGM</span>
                <h2 className="h2 text-white">
                  Bersama menguatkan kemandirian peternak di Kalurahan Banyurejo.
                </h2>
                <p className="text-white/80 text-sm sm:text-base">
                  Kenali lebih dekat kelompok ternak mitra Sedyo Makmur &amp; Sedyo Manunggal, produk unggulan, serta
                  arsip kegiatan Aksara Peduli FKH UGM.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <Link href={`/${locale}/products`} className="btn btn-yellow">
                  Buka Katalog Produk <ArrowRight size={16} />
                </Link>
                <Link href={`/${locale}/activities`} className="btn bg-white text-forest-900">
                  Lihat Kegiatan
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
