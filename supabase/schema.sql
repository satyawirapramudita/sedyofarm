-- ============================================================================
-- sedyofarm (Aksara Peduli FKH UGM) — Supabase PostgreSQL Production Schema
-- Run this once in Supabase SQL Editor (or via `npm run db:init:pg`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS partner_groups (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_id TEXT NOT NULL,
  name_en TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'farmer_group',
  location TEXT NOT NULL,
  description_id TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  member_count INTEGER,
  active_since INTEGER,
  is_public INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  google_subject TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'seller' CHECK (role IN ('pending_seller', 'seller', 'admin', 'super_admin')),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('pending', 'active', 'suspended', 'rejected', 'revoked')),
  preferred_locale TEXT NOT NULL DEFAULT 'id',
  partner_group_id TEXT REFERENCES partner_groups(id),
  whatsapp_number TEXT,
  whatsapp_verified INTEGER NOT NULL DEFAULT 0,
  token_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS owner_profiles (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  partner_group_id TEXT NOT NULL REFERENCES partner_groups(id),
  whatsapp_number TEXT,
  barn_patch_reference TEXT,
  consent_status TEXT NOT NULL DEFAULT 'pending' CHECK (consent_status IN ('pending', 'granted', 'revoked')),
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  contact_seller_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_id TEXT NOT NULL,
  name_en TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  commercialization_required INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  partner_group_id TEXT NOT NULL REFERENCES partner_groups(id),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  owner_profile_id TEXT REFERENCES owner_profiles(id) ON DELETE SET NULL,
  title_id TEXT NOT NULL,
  description_id TEXT NOT NULL DEFAULT '',
  title_en TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  price_amount_idr BIGINT,
  price_unit TEXT,
  price_type TEXT NOT NULL DEFAULT 'contact_for_quote' CHECK (price_type IN ('fixed', 'negotiable', 'contact_for_quote')),
  moderation_status TEXT NOT NULL DEFAULT 'published' CHECK (moderation_status IN ('draft', 'pending_review', 'needs_revision', 'rejected', 'published', 'archived')),
  availability_status TEXT NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'sold', 'out_of_stock', 'preorder_open', 'preorder_closed')),
  commercialization_status TEXT NOT NULL DEFAULT 'not_applicable' CHECK (commercialization_status IN ('not_applicable', 'pending_approval', 'approved', 'not_approved')),
  is_featured INTEGER NOT NULL DEFAULT 0,
  is_demo INTEGER NOT NULL DEFAULT 0,
  public_visibility INTEGER NOT NULL DEFAULT 1,
  cattle_code TEXT,
  breed TEXT,
  sex TEXT,
  age_months INTEGER,
  body_weight_kg DOUBLE PRECISION,
  weight_measured_at TEXT,
  health_summary_public TEXT,
  reproductive_summary_public TEXT,
  dam_sire_note TEXT,
  barn_patch_reference TEXT,
  net_weight_kg DOUBLE PRECISION,
  ingredients_public TEXT,
  nutrition_highlights_public TEXT,
  target_livestock TEXT,
  feeding_instructions_public TEXT,
  storage_instructions_public TEXT,
  patent_number TEXT,
  patent_holder TEXT,
  inventor_credits TEXT,
  technical_summary_public TEXT,
  safety_note TEXT,
  operator_requirement_note TEXT,
  lead_time_days INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS product_media (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  media_type TEXT NOT NULL DEFAULT 'image',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS marketplace_links (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK (channel IN ('shopee', 'tokopedia', 'other')),
  destination_url TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_revisions (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  submitted_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  revision_no INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending_review', 'needs_revision', 'rejected', 'approved')),
  content_snapshot_json TEXT NOT NULL,
  admin_feedback TEXT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  UNIQUE (product_id, revision_no)
);

CREATE TABLE IF NOT EXISTS review_actions (
  id TEXT PRIMARY KEY,
  revision_id TEXT NOT NULL REFERENCES product_revisions(id) ON DELETE CASCADE,
  reviewer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  partner_group_id TEXT REFERENCES partner_groups(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  title_id TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  summary_id TEXT NOT NULL DEFAULT '',
  summary_en TEXT NOT NULL DEFAULT '',
  body_id TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  image_caption TEXT NOT NULL DEFAULT '',
  gallery_urls_json TEXT NOT NULL DEFAULT '[]',
  event_date TEXT,
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  role_id TEXT NOT NULL,
  discipline TEXT NOT NULL,
  bio_id TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  publication_consent INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cms_pages (
  id TEXT PRIMARY KEY,
  page_key TEXT NOT NULL UNIQUE,
  title_id TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  body_id TEXT NOT NULL DEFAULT '',
  body_en TEXT NOT NULL DEFAULT '',
  is_visible INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL,
  is_sensitive INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS outbound_click_events (
  id TEXT PRIMARY KEY,
  product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  channel TEXT NOT NULL,
  partner_group_id TEXT REFERENCES partner_groups(id) ON DELETE SET NULL,
  locale TEXT NOT NULL DEFAULT 'id',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS page_view_events (
  id TEXT PRIMARY KEY,
  page_path TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'id',
  visitor_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY,
  product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  channel TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT 'unknown',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_products_public ON products(moderation_status, public_visibility, availability_status);
CREATE INDEX IF NOT EXISTS idx_products_group ON products(partner_group_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_product_media_product ON product_media(product_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_revisions_status ON product_revisions(status, submitted_at);
CREATE INDEX IF NOT EXISTS idx_outbound_date ON outbound_click_events(created_at);
CREATE INDEX IF NOT EXISTS idx_pageviews_date ON page_view_events(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_date ON audit_logs(created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_whatsapp ON users(whatsapp_number) WHERE whatsapp_number IS NOT NULL;

-- Enable Row Level Security (RLS) on all tables so direct anon client access is blocked
-- (All queries execute server-side via Next.js API routes & Server Components)
ALTER TABLE partner_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE owner_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE review_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE cms_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbound_click_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE page_view_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE inquiries ENABLE ROW LEVEL SECURITY;
