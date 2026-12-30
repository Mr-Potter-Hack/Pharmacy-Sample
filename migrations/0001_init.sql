-- UP Pharmacy Disclosure — Phase 2 Multi-Tenant D1 SQLite Schema
-- Apply with: wrangler d1 migrations apply <DB_NAME> --remote
-- (Cloudflare D1 enforces foreign key constraints by default.)

CREATE TABLE IF NOT EXISTS shops (
  shop_id TEXT PRIMARY KEY,
  domain TEXT NOT NULL,
  shop_name TEXT NOT NULL,
  shop_name_hi TEXT DEFAULT '',
  tagline TEXT DEFAULT '',
  tagline_hi TEXT DEFAULT '',
  licence_holder TEXT DEFAULT '',
  licence_no_20 TEXT DEFAULT '',
  licence_no_21 TEXT DEFAULT '',
  licence_valid_upto TEXT DEFAULT '',
  district TEXT DEFAULT '',
  state TEXT DEFAULT 'Uttar Pradesh',
  address TEXT DEFAULT '',
  address_hi TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  whatsapp TEXT DEFAULT '',
  maps_url TEXT DEFAULT '',
  pharmacist_name TEXT DEFAULT '',
  pharmacist_name_hi TEXT DEFAULT '',
  pharmacist_qualification TEXT DEFAULT '',
  pharmacist_qualification_hi TEXT DEFAULT '',
  pharmacist_reg_no TEXT DEFAULT '',
  pharmacist_reg_valid TEXT DEFAULT '',
  -- Supports either /photos/<slug>.jpg (or ./photos/...) or a compact resized JPEG data URL (< 100 KB)
  pharmacist_photo TEXT DEFAULT './photos/pharmacist-avatar.svg',
  update_frequency TEXT DEFAULT 'Weekly',
  drug_inspector_office TEXT DEFAULT '',
  last_updated TEXT,
  last_updated_display TEXT,
  -- 1 = DIY self-serve, 0 = managed by developer
  can_self_edit INTEGER NOT NULL DEFAULT 0,
  -- 1 = active public disclosure, 0 = paused/unpaid
  is_active INTEGER NOT NULL DEFAULT 1,
  -- SHA-256 hex digest of a 24-char random access key; NULL for managed-only shops
  access_key_hash TEXT,
  max_bulk_per_day INTEGER NOT NULL DEFAULT 2,
  mode TEXT NOT NULL DEFAULT 'retail' CHECK (mode IN ('retail', 'hospital')),
  sample_banner INTEGER NOT NULL DEFAULT 0,
  today_publish_date TEXT,
  today_publish_count INTEGER NOT NULL DEFAULT 0,
  last_publish_ts INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_shops_domain ON shops(domain);

CREATE TABLE IF NOT EXISTS medicines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
  medicine_name TEXT NOT NULL,
  salt TEXT DEFAULT '—',
  pack TEXT DEFAULT '',
  schedule TEXT DEFAULT 'OTC',
  status TEXT NOT NULL DEFAULT 'In Stock',
  manufacturer TEXT DEFAULT '',
  ptr REAL DEFAULT 0,
  ptc REAL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_medicines_shop_id ON medicines(shop_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_medicines_shop_name ON medicines(shop_id, medicine_name COLLATE NOCASE);

-- STRICTLY PRIVATE: Never query or expose supplier_kyc on public endpoints
CREATE TABLE IF NOT EXISTS supplier_kyc (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
  agent_name TEXT NOT NULL,
  firm_name TEXT NOT NULL,
  firm_dl_no TEXT NOT NULL,
  mobile TEXT NOT NULL,
  address TEXT DEFAULT '',
  id_proof_ref TEXT NOT NULL,
  verified_date TEXT DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_kyc_shop_id ON supplier_kyc(shop_id);

CREATE TABLE IF NOT EXISTS publish_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  upload_mode TEXT NOT NULL,
  added_count INTEGER DEFAULT 0,
  updated_count INTEGER DEFAULT 0,
  removed_count INTEGER DEFAULT 0,
  unchanged_count INTEGER DEFAULT 0,
  created_at_ist TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_publish_logs_shop_id ON publish_logs(shop_id);
