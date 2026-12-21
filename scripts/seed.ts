import './load-env';
import bcrypt from 'bcryptjs';
import { getDb, closeDb } from '../lib/db';

/**
 * Idempotent PostgreSQL seed script for sedyofarm (Supabase).
 * Reads initial account credentials from environment variables so no production secrets are hardcoded.
 */
async function seed() {
  const db = getDb();
  const now = new Date().toISOString();

  // 1. Partner Groups (Canonical Padukuhan Nglengsi Wetan & Nglengsi Kulon)
  const groups = [
    {
      id: 'group-sedyo-makmur',
      slug: 'sedyo-makmur',
      name_id: 'Kelompok Ternak Sedyo Makmur',
      name_en: 'Kelompok Ternak Sedyo Makmur',
      location: 'Padukuhan Nglengsi Wetan, Kalurahan Banyurejo, Kapanewon Tempel, Sleman',
      desc_id:
        'Kelompok ternak mitra Aksara Peduli FKH UGM di Padukuhan Nglengsi Wetan yang berfokus pada pembibitan pedet, pemeliharaan sapi potong, dan penerapan pakan complete feed.',
      desc_en: 'Kelompok ternak mitra Aksara Peduli FKH UGM di Padukuhan Nglengsi Wetan.',
      members: 24,
      active: 2019,
    },
    {
      id: 'group-sedyo-manunggal',
      slug: 'sedyo-manunggal',
      name_id: 'Kelompok Ternak Sedyo Manunggal',
      name_en: 'Kelompok Ternak Sedyo Manunggal',
      location: 'Padukuhan Nglengsi Kulon, Kalurahan Banyurejo, Kapanewon Tempel, Sleman',
      desc_id:
        'Kelompok ternak mitra Aksara Peduli FKH UGM di Padukuhan Nglengsi Kulon yang berfokus pada kaderisasi kesehatan hewan, deteksi estrus dini, serta pemeliharaan indukan dan pejantan unggul.',
      desc_en: 'Kelompok ternak mitra Aksara Peduli FKH UGM di Padukuhan Nglengsi Kulon.',
      members: 30,
      active: 2020,
    },
  ];

  const upsertGroup = db.prepare(`
    INSERT INTO partner_groups (
      id, slug, name_id, name_en, kind, location, description_id, description_en, member_count, active_since, is_public
    ) VALUES (?, ?, ?, ?, 'farmer_group', ?, ?, ?, ?, ?, 1)
    ON CONFLICT (id) DO UPDATE SET
      name_id = EXCLUDED.name_id,
      location = EXCLUDED.location,
      description_id = EXCLUDED.description_id,
      member_count = EXCLUDED.member_count,
      active_since = EXCLUDED.active_since,
      is_public = 1
  `);
  for (const g of groups) {
    await upsertGroup.run(g.id, g.slug, g.name_id, g.name_en, g.location, g.desc_id, g.desc_en, g.members, g.active);
  }

  // 2. Categories
  const upsertCategory = db.prepare(`
    INSERT INTO categories (id, slug, name_id, name_en, sort_order, is_active, commercialization_required)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET
      name_id = EXCLUDED.name_id,
      sort_order = EXCLUDED.sort_order,
      is_active = 1
  `);
  const categories: Array<[string, string, string, string, number, number, number]> = [
    ['cat-cattle', 'pedet-sapi', 'Pedet', 'Pedet', 1, 1, 0],
    ['cat-bull', 'pejantan-sapi', 'Pejantan', 'Pejantan', 2, 1, 0],
    ['cat-cow', 'indukan-sapi', 'Indukan', 'Indukan', 3, 1, 0],
    ['cat-feed', 'complete-feed', 'Pakan (Complete Feed)', 'Complete Feed', 4, 1, 0],
    ['cat-tali', 'tali-medis', 'Tali Medis', 'Tali Medis', 5, 1, 1],
    ['cat-estrus', 'alat-deteksi-estrus-ib', 'Inseminator', 'Inseminator', 6, 1, 1],
  ];
  for (const c of categories) {
    await upsertCategory.run(...c);
  }

  // 3. Initial Accounts (from env vars; fail fast in production if missing)
  const isProd = process.env.NODE_ENV === 'production';
  const superAdminEmail = process.env.SEED_SUPERADMIN_EMAIL || 'root@sedyofarm.local';
  const superAdminPassword = process.env.SEED_SUPERADMIN_PASSWORD || process.env.DEFAULT_SUPERADMIN_PASSWORD || (isProd ? '' : 'DemoRoot123!');
  const adminEmail = process.env.SEED_ADMIN_EMAIL || process.env.DEFAULT_ADMIN_EMAIL || 'admin@sedyofarm.local';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || process.env.DEFAULT_ADMIN_PASSWORD || (isProd ? '' : 'DemoAdmin123!');
  const sellerEmail = process.env.SEED_SELLER_EMAIL || process.env.DEFAULT_SELLER_EMAIL || 'seller@sedyofarm.local';
  const sellerPassword = process.env.SEED_SELLER_PASSWORD || process.env.DEFAULT_SELLER_PASSWORD || (isProd ? '' : 'DemoSeller123!');

  if (!superAdminPassword || !adminPassword || !sellerPassword) {
    throw new Error('SEED_SUPERADMIN_PASSWORD, SEED_ADMIN_PASSWORD, and SEED_SELLER_PASSWORD must be set in production.');
  }

  const adminId = 'user-demo-admin';
  const sellerId = 'user-demo-seller';
  const seller2Id = 'user-demo-pending';

  // Use ON CONFLICT DO NOTHING so re-running seed never reactivates suspended/revoked/demoted accounts
  const upsertUser = db.prepare(`
    INSERT INTO users (
      id, email, password_hash, display_name, role, account_status,
      partner_group_id, preferred_locale, whatsapp_number, whatsapp_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'id', ?, 1)
    ON CONFLICT (id) DO NOTHING
  `);

  await upsertUser.run(
    'user-demo-superadmin',
    superAdminEmail,
    bcrypt.hashSync(superAdminPassword, 10),
    'Super Administrator Aksara',
    'super_admin',
    'active',
    null,
    '+6281129004411'
  );
  await upsertUser.run(
    adminId,
    adminEmail,
    bcrypt.hashSync(adminPassword, 10),
    'Administrator Program',
    'admin',
    'active',
    null,
    '+6281129004410'
  );
  await upsertUser.run(
    sellerId,
    sellerEmail,
    bcrypt.hashSync(sellerPassword, 10),
    'Budi Santoso',
    'seller',
    'active',
    'group-sedyo-makmur',
    '+6281234567890'
  );
  await upsertUser.run(
    seller2Id,
    'slamet@sedyofarm.local',
    bcrypt.hashSync(sellerPassword, 10),
    'Slamet Widodo',
    'seller',
    'active',
    'group-sedyo-manunggal',
    '+6281398765432'
  );

  // 4. Verified Owner Profiles
  const upsertOwner = db.prepare(`
    INSERT INTO owner_profiles (
      id, display_name, partner_group_id, whatsapp_number, barn_patch_reference,
      consent_status, verification_status, contact_seller_id, created_by
    ) VALUES (?, ?, ?, ?, ?, 'granted', 'verified', ?, ?)
    ON CONFLICT (id) DO UPDATE SET
      display_name = EXCLUDED.display_name,
      partner_group_id = EXCLUDED.partner_group_id,
      whatsapp_number = EXCLUDED.whatsapp_number,
      consent_status = 'granted',
      verification_status = 'verified',
      contact_seller_id = EXCLUDED.contact_seller_id
  `);
  await upsertOwner.run('owner-demo', 'Budi Santoso', 'group-sedyo-makmur', '+6281234567890', 'Nglengsi Wetan', sellerId, sellerId);
  await upsertOwner.run('owner-slamet', 'Slamet Widodo', 'group-sedyo-manunggal', '+6281398765432', 'Nglengsi Kulon', seller2Id, seller2Id);

  // 5. Products (3 Non-Sapi + 3 Sapi)
  const products = [
    {
      id: 'prod-demo-feed',
      slug: 'complete-feed-sapi-potong-50-kg',
      cat: 'cat-feed',
      group: 'group-sedyo-makmur',
      title: 'Complete Feed Sapi Potong 50 kg',
      desc: 'Complete Feed Sapi Potong 50 kg diformulasikan bersama tim nutrisi FKH UGM untuk membantu percepatan pertambahan bobot badan harian ternak sapi rakyat secara efisien. Kemasan karung 50 kg siap pakai.',
      availability: 'available',
      commercial: 'approved',
      featured: 1,
      price: 245000,
      unit: '/ karung',
      priceType: 'fixed',
      code: null,
      breed: null,
      sex: null,
      age: null,
      weight: null,
      health: null,
      repro: null,
      owner: null,
      patent: null,
      safety: null,
      gallery: [
        '/images/aksara/complete-feed.jpg',
        '/images/aksara/sedyo-manunggal.jpg',
        '/images/aksara/kegiatan-sosialisasi.jpg',
        '/images/aksara/sedyo-makmur.jpg',
      ],
      shopee: 'https://shopee.co.id/banyurejo-complete-feed',
    },
    {
      id: 'prod-estrus-showcase',
      slug: 'kamera-deteksi-estrus-dan-ib',
      cat: 'cat-estrus',
      group: 'group-sedyo-manunggal',
      title: 'Kamera Deteksi Estrus & Inseminasi Buatan',
      desc: 'Perangkat visualisasi veteriner hasil riset FKH UGM (Paten Sederhana IDS000008279) untuk membantu ketepatan deteksi birahi (estrus) dan pelaksanaan inseminasi buatan pada sapi rakyat.',
      availability: 'available',
      commercial: 'pending_approval',
      featured: 1,
      price: null,
      unit: null,
      priceType: 'contact_for_quote',
      code: null,
      breed: null,
      sex: null,
      age: null,
      weight: null,
      health: null,
      repro: null,
      owner: null,
      patent: 'IDS000008279',
      safety: 'Penggunaan mengikuti SOP keamanan veteriner dan supervisi tenaga kompeten FKH UGM.',
      gallery: [
        '/images/aksara/inseminator.jpg',
        '/images/aksara/kegiatan-sinkronisasi.jpg',
        '/images/aksara/kegiatan-usg.jpg',
        '/images/aksara/sedyo-manunggal.jpg',
      ],
      shopee: null,
    },
    {
      id: 'prod-tali-showcase',
      slug: 'tali-medis-penanganan-distokia',
      cat: 'cat-tali',
      group: 'group-sedyo-makmur',
      title: 'Tali Medis Penanganan Distokia',
      desc: 'Inovasi alat bantu penanganan kesulitan melahirkan (distokia) pada ternak ruminansia berbasis Paten Indonesia IDP000089008 B karya tim peneliti FKH UGM.',
      availability: 'available',
      commercial: 'pending_approval',
      featured: 1,
      price: null,
      unit: null,
      priceType: 'contact_for_quote',
      code: null,
      breed: null,
      sex: null,
      age: null,
      weight: null,
      health: null,
      repro: null,
      owner: null,
      patent: 'IDP000089008 B',
      safety: 'Informasi ini bukan pengganti tindakan klinis dokter hewan. Penggunaan wajib sesuai SOP.',
      gallery: [
        '/images/aksara/tali-medis.jpg',
        '/images/aksara/kegiatan-sosialisasi.jpg',
        '/images/aksara/sedyo-makmur.jpg',
        '/images/aksara/hero-aksara.jpg',
      ],
      shopee: null,
    },
    {
      id: 'prod-demo-calf',
      slug: 'pedet-limousin-cross-sm-2026-014',
      cat: 'cat-cattle',
      group: 'group-sedyo-makmur',
      title: 'Pedet Limousin Cross #SM-2026-014',
      desc: 'Pedet jantan sehat hasil pembibitan Kelompok Ternak Sedyo Makmur, Padukuhan Nglengsi Wetan. Pertumbuhan bobot stabil dan sudah menerima pendampingan kesehatan rutin tim FKH UGM.',
      availability: 'available',
      commercial: 'not_applicable',
      featured: 1,
      price: 14500000,
      unit: null,
      priceType: 'negotiable',
      code: 'SM-2026-014',
      breed: 'Limousin Cross',
      sex: 'Jantan',
      age: 7,
      weight: 145,
      health: 'Vaksinasi PMK dosis 1 & 2 lengkap, obat cacing rutin setiap 3 bulan, nafsu makan sangat baik.',
      repro: 'Indukan sehat dengan riwayat kelahiran normal tanpa distokia.',
      owner: 'owner-demo',
      patent: null,
      safety: null,
      gallery: [
        '/images/aksara/pedet-sapi.jpg',
        '/images/aksara/pejantan-sapi.jpg',
        '/images/aksara/indukan-sapi.jpg',
        '/images/aksara/sedyo-makmur.jpg',
      ],
      shopee: null,
    },
    {
      id: 'prod-demo-bull',
      slug: 'pejantan-sapi-simmental-sm-2026-021',
      cat: 'cat-bull',
      group: 'group-sedyo-makmur',
      title: 'Pejantan Sapi Simmental #SM-2026-021',
      desc: 'Pejantan sapi Simmental produktif dengan postur kuat dan pakan complete feed terukur dari Kelompok Ternak Sedyo Makmur, Padukuhan Nglengsi Wetan.',
      availability: 'available',
      commercial: 'not_applicable',
      featured: 0,
      price: null,
      unit: null,
      priceType: 'contact_for_quote',
      code: 'SM-2026-021',
      breed: 'Simmental',
      sex: 'Jantan',
      age: 24,
      weight: 420,
      health: 'Sehat, rutin vitamin & pemeriksaan kesehatan oleh tim FKH UGM.',
      repro: 'Performa tubuh dan kondisi reproduksi prima.',
      owner: 'owner-demo',
      patent: null,
      safety: null,
      gallery: [
        '/images/aksara/pejantan-sapi.jpg',
        '/images/aksara/pedet-sapi.jpg',
        '/images/aksara/kegiatan-sinkronisasi.jpg',
        '/images/aksara/sedyo-makmur.jpg',
      ],
      shopee: null,
    },
    {
      id: 'prod-demo-cow',
      slug: 'indukan-sapi-po-produktif-sn-2026-008',
      cat: 'cat-cow',
      group: 'group-sedyo-manunggal',
      title: 'Indukan Sapi PO Produktif #SN-2026-008',
      desc: 'Indukan Peranakan Ongole (PO) produktif milik anggota Kelompok Ternak Sedyo Manunggal, Padukuhan Nglengsi Kulon. Riwayat kebuntingan dan kelahiran terpantau baik.',
      availability: 'available',
      commercial: 'not_applicable',
      featured: 0,
      price: 23000000,
      unit: null,
      priceType: 'negotiable',
      code: 'SN-2026-008',
      breed: 'Peranakan Ongole (PO)',
      sex: 'Betina',
      age: 36,
      weight: 380,
      health: 'Pemeriksaan USG & kebuntingan rutin bersama dokter hewan FKH UGM.',
      repro: 'Riwayat melahirkan 2 kali normal, siklus birahi teratur.',
      owner: 'owner-slamet',
      patent: null,
      safety: null,
      gallery: [
        '/images/aksara/indukan-sapi.jpg',
        '/images/aksara/kegiatan-usg.jpg',
        '/images/aksara/pedet-sapi.jpg',
        '/images/aksara/sedyo-manunggal.jpg',
      ],
      shopee: null,
    },
  ];

  const upsertProduct = db.prepare(`
    INSERT INTO products (
      id, slug, category_id, partner_group_id, created_by, owner_profile_id,
      title_id, description_id, title_en, description_en,
      price_amount_idr, price_unit, price_type,
      moderation_status, availability_status, commercialization_status,
      is_featured, is_demo, public_visibility,
      cattle_code, breed, sex, age_months, body_weight_kg,
      health_summary_public, reproductive_summary_public,
      patent_number, patent_holder, technical_summary_public, safety_note,
      created_at, published_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?,
      'published', ?, ?,
      ?, 0, 1,
      ?, ?, ?, ?, ?,
      ?, ?,
      ?, 'Universitas Gadjah Mada', ?, ?,
      ?, ?
    )
    ON CONFLICT (id) DO UPDATE SET
      slug = EXCLUDED.slug,
      category_id = EXCLUDED.category_id,
      partner_group_id = EXCLUDED.partner_group_id,
      owner_profile_id = EXCLUDED.owner_profile_id,
      title_id = EXCLUDED.title_id,
      description_id = EXCLUDED.description_id,
      price_amount_idr = EXCLUDED.price_amount_idr,
      price_unit = EXCLUDED.price_unit,
      price_type = EXCLUDED.price_type,
      moderation_status = 'published',
      availability_status = EXCLUDED.availability_status,
      commercialization_status = EXCLUDED.commercialization_status,
      is_demo = 0,
      public_visibility = 1,
      cattle_code = EXCLUDED.cattle_code,
      breed = EXCLUDED.breed,
      sex = EXCLUDED.sex,
      age_months = EXCLUDED.age_months,
      body_weight_kg = EXCLUDED.body_weight_kg,
      health_summary_public = EXCLUDED.health_summary_public,
      reproductive_summary_public = EXCLUDED.reproductive_summary_public,
      patent_number = EXCLUDED.patent_number,
      safety_note = EXCLUDED.safety_note
  `);

  for (const p of products) {
    const createdBy = p.owner === 'owner-demo' ? sellerId : p.owner === 'owner-slamet' ? seller2Id : adminId;
    await upsertProduct.run(
      p.id,
      p.slug,
      p.cat,
      p.group,
      createdBy,
      p.owner,
      p.title,
      p.desc,
      p.title,
      p.desc,
      p.price,
      p.unit,
      p.priceType,
      p.availability,
      p.commercial,
      p.featured,
      p.code,
      p.breed,
      p.sex,
      p.age,
      p.weight,
      p.health,
      p.repro,
      p.patent,
      p.desc,
      p.safety,
      now,
      now
    );

    await db.prepare(`DELETE FROM product_media WHERE product_id = ?`).run(p.id);
    for (let idx = 0; idx < p.gallery.length; idx++) {
      await db
        .prepare(`INSERT INTO product_media (id, product_id, url, alt_text, sort_order) VALUES (?, ?, ?, ?, ?)`)
        .run(`media-${p.id}-${idx}`, p.id, p.gallery[idx], `${p.title} (${idx + 1})`, idx);
    }

    if (p.shopee) {
      await db.prepare(`DELETE FROM marketplace_links WHERE product_id = ?`).run(p.id);
      await db
        .prepare(
          `INSERT INTO marketplace_links (id, product_id, channel, destination_url, is_active) VALUES (?, ?, 'shopee', ?, 1)`
        )
        .run(`link-${p.id}-shopee`, p.id, p.shopee);
    }
  }

  // 6. Field Activities
  const activities = [
    {
      id: 'activity-1',
      group: 'group-sedyo-makmur',
      slug: 'pemeriksaan-kebuntingan-dan-pengobatan-masal-ternak',
      title: 'Pemeriksaan Kebuntingan & Pengobatan Masal Ternak di Banyurejo',
      summary:
        'Tim dokter hewan dan mahasiswa FKH UGM melakukan pemeriksaan reproduksi, pemberian vitamin, serta pengobatan masal ternak sapi milik anggota Sedyo Makmur dan Sedyo Manunggal.',
      body:
        'Program Aksara Peduli FKH UGM secara berkala melaksanakan kunjungan lapangan untuk memastikan kondisi kesehatan reproduksi sapi rakyat di Kalurahan Banyurejo tetap optimal.\n\nPemeriksaan dilakukan menyeluruh mulai dari evaluasi skor kondisi tubuh (BCS), pemeriksaan USG kebuntingan, hingga pemberian vitamin dan obat cacing.',
      img: '/images/aksara/pedet-sapi.jpg',
      caption: 'Tim FKH UGM bersama peternak saat pengobatan masal dan pemeriksaan ternak di Banyurejo.',
      gallery: JSON.stringify(['/images/aksara/pejantan-sapi.jpg', '/images/aksara/kegiatan-usg.jpg', '/images/aksara/indukan-sapi.jpg']),
      date: '2026-11-21',
    },
    {
      id: 'activity-2',
      group: 'group-sedyo-makmur',
      slug: 'pelatihan-pembuatan-pakan-complete-feed-ruminansia',
      title: 'Pelatihan Pembuatan Pakan Complete Feed Ruminansia',
      summary:
        'Praktik formulasi ransum pakan komplit seimbang berbasis hijauan dan konsentrat lokal untuk meningkatkan efisiensi penggemukan sapi potong.',
      body:
        'Bersama tim nutrisi ternak FKH UGM, peternak Sedyo Makmur (Nglengsi Wetan) dan Sedyo Manunggal (Nglengsi Kulon) mempraktikkan langsung pencampuran bahan pakan lokal menjadi Complete Feed siap pakai.',
      img: '/images/aksara/complete-feed.jpg',
      caption: 'Praktik pembuatan dan pengemasan Complete Feed bersama peternak mitra.',
      gallery: JSON.stringify(['/images/aksara/sedyo-makmur.jpg', '/images/aksara/kegiatan-sosialisasi.jpg']),
      date: '2026-11-22',
    },
    {
      id: 'activity-3',
      group: 'group-sedyo-manunggal',
      slug: 'pelatihan-alat-deteksi-estrus-dan-tali-medis-distokia',
      title: 'Pelatihan Penggunaan Alat Deteksi Estrus & Tali Medis Distokia',
      summary:
        'Simulasi operasional kamera deteksi estrus (Paten IDS000008279) serta SOP keamanan penggunaan Tali Medis Distokia (Paten IDP000089008 B) bagi kader peternak.',
      body:
        'Hilirisasi riset FKH UGM diwujudkan melalui pelatihan langsung penggunaan perangkat bantu deteksi estrus dan inseminasi buatan serta Tali Medis Penanganan Distokia.',
      img: '/images/aksara/inseminator.jpg',
      caption: 'Aplikasi lapangan perangkat deteksi estrus dan pelatihan SOP Tali Medis FKH UGM.',
      gallery: JSON.stringify(['/images/aksara/tali-medis.jpg', '/images/aksara/kegiatan-sinkronisasi.jpg']),
      date: '2026-12-05',
    },
    {
      id: 'activity-4',
      group: 'group-sedyo-manunggal',
      slug: 'sosialisasi-manajemen-kesehatan-dan-reproduksi-sapi',
      title: 'Sosialisasi & Kaderisasi Manajemen Kesehatan Reproduksi Sapi',
      summary:
        'Diskusi malam dan pembekalan kader peternak terkait manajemen kandang, deteksi birahi, sinkronisasi estrus, dan pemasaran digital ternak.',
      body:
        'Kegiatan sosialisasi mempertemukan dosen pembimbing, mahasiswa Aksara Peduli FKH UGM, serta anggota Kelompok Ternak Sedyo Makmur dan Sedyo Manunggal dalam pengenalan platform sedyofarm.',
      img: '/images/aksara/kegiatan-sosialisasi.jpg',
      caption: 'Sesi sosialisasi manajemen kesehatan dan reproduksi sapi bersama peternak Banyurejo.',
      gallery: JSON.stringify(['/images/aksara/sedyo-manunggal.jpg', '/images/aksara/hero-aksara.jpg']),
      date: '2026-11-30',
    },
  ];

  const upsertActivity = db.prepare(`
    INSERT INTO activities (
      id, partner_group_id, slug, title_id, title_en, summary_id, summary_en,
      body_id, image_url, image_caption, gallery_urls_json, event_date, is_published
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT (id) DO UPDATE SET
      partner_group_id = EXCLUDED.partner_group_id,
      slug = EXCLUDED.slug,
      title_id = EXCLUDED.title_id,
      summary_id = EXCLUDED.summary_id,
      body_id = EXCLUDED.body_id,
      image_url = EXCLUDED.image_url,
      image_caption = EXCLUDED.image_caption,
      gallery_urls_json = EXCLUDED.gallery_urls_json,
      event_date = EXCLUDED.event_date,
      is_published = 1
  `);
  for (const a of activities) {
    await upsertActivity.run(
      a.id,
      a.group,
      a.slug,
      a.title,
      a.title,
      a.summary,
      a.summary,
      a.body,
      a.img,
      a.caption,
      a.gallery,
      a.date
    );
  }

  // 7. Main 4 CMS Pages
  const upsertCms = db.prepare(`
    INSERT INTO cms_pages (id, page_key, title_id, body_id, is_visible)
    VALUES (?, ?, ?, ?, 1)
    ON CONFLICT (page_key) DO NOTHING
  `);
  for (const [id, key, title, body] of [
    ['cms-home', 'home', 'Home', 'Halaman utama sedyofarm.'],
    ['cms-partners', 'partners', 'Kolaborator', 'Halaman profil kolaborator dan kelompok ternak mitra.'],
    ['cms-activities', 'activities', 'Kegiatan', 'Halaman dokumentasi kegiatan lapangan Aksara Peduli FKH UGM.'],
    ['cms-products', 'products', 'Produk', 'Halaman katalog utama produk sapi dan inovasi peternakan.'],
  ]) {
    await upsertCms.run(id, key, title, body);
  }

  // 8. System Settings
  const insSetting = db.prepare(`
    INSERT INTO system_settings (setting_key, setting_value, is_sensitive)
    VALUES (?, ?, ?)
    ON CONFLICT (setting_key) DO NOTHING
  `);
  for (const [k, v, s] of [
    ['site_name', 'sedyofarm', 0],
    ['public_contact_whatsapp', '+6281129004410', 1],
    ['professor_preorder_whatsapp', '+6281129004410', 1],
    ['commercial_tali_medis', 'false', 0],
    ['commercial_estrus_device', 'false', 0],
    ['google_oauth_enabled', 'false', 0],
  ] as Array<[string, string, number]>) {
    await insSetting.run(k, v, s);
  }

  console.log('[db:seed] Seed PostgreSQL selesai!');
  console.log(`  Super Admin : ${superAdminEmail}`);
  console.log(`  Admin       : ${adminEmail}`);
  console.log(`  Seller 1    : ${sellerEmail}`);
}

seed()
  .catch((err) => {
    console.error('[db:seed] Seed gagal:', err);
    process.exit(1);
  })
  .finally(() => closeDb());
