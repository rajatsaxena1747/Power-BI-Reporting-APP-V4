-- Enterprise Reporting Portal schema for Neon PostgreSQL.
-- Also applied automatically (idempotently) on first server request when DATABASE_URL is configured.

CREATE TABLE IF NOT EXISTS portal_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS portal_companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS portal_business_units (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES portal_companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_portal_business_units_company_id
  ON portal_business_units(company_id);

CREATE TABLE IF NOT EXISTS portal_reports (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category_id TEXT NOT NULL,
  company_id TEXT NOT NULL REFERENCES portal_companies(id) ON DELETE CASCADE,
  business_unit_ids TEXT[] NOT NULL DEFAULT '{}',
  icon TEXT NOT NULL DEFAULT '',
  workspace_id TEXT NOT NULL DEFAULT '',
  power_bi_report_id TEXT NOT NULL DEFAULT '',
  public_embed_url TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  visible_roles TEXT[] NOT NULL DEFAULT '{}',
  added_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_portal_reports_company_id
  ON portal_reports(company_id);

CREATE TABLE IF NOT EXISTS portal_users (
  id TEXT PRIMARY KEY,
  auth_user_id TEXT UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  company_ids TEXT[] NOT NULL DEFAULT '{}',
  business_unit_ids TEXT[] NOT NULL DEFAULT '{}',
  report_ids TEXT[] NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS portal_user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES portal_users(id) ON DELETE CASCADE,
  favourite_ids TEXT[] NOT NULL DEFAULT '{}',
  recent_ids TEXT[] NOT NULL DEFAULT '{}',
  selected_company_id TEXT NOT NULL DEFAULT '',
  selected_business_unit_id TEXT NOT NULL DEFAULT 'all'
);

CREATE TABLE IF NOT EXISTS portal_report_view_counts (
  user_id TEXT NOT NULL REFERENCES portal_users(id) ON DELETE CASCADE,
  report_id TEXT NOT NULL REFERENCES portal_reports(id) ON DELETE CASCADE,
  view_count INTEGER NOT NULL DEFAULT 0,
  last_viewed_at TEXT NOT NULL,
  last_view_id TEXT NOT NULL,
  PRIMARY KEY (user_id, report_id)
);

CREATE TABLE IF NOT EXISTS portal_report_view_events (
  user_id TEXT NOT NULL REFERENCES portal_users(id) ON DELETE CASCADE,
  report_id TEXT NOT NULL REFERENCES portal_reports(id) ON DELETE CASCADE,
  view_id TEXT NOT NULL,
  viewed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, report_id, view_id)
);

CREATE INDEX IF NOT EXISTS idx_portal_report_view_events_viewed_at
  ON portal_report_view_events(viewed_at);
