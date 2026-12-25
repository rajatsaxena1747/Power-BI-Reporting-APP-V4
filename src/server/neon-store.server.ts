import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

import {
  ADMIN_ROLES,
  ALL_BUSINESS_UNITS,
  CATEGORIES,
  INITIAL_BUSINESS_UNITS,
  INITIAL_COMPANIES,
  INITIAL_REPORTS,
  type BusinessUnit,
  type Category,
  type Company,
  type Report,
  type ReportActivityRange,
  type ReportViewAuditEntry,
  type ReportViewCounter,
  type ReportViewEvent,
  type Role,
  type UserPreferences,
} from "@/lib/portal-data";

export interface NeonStoredUser {
  id: string;
  authUserId: string | null;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  companyIds: string[];
  businessUnitIds: string[];
  reportIds: string[];
  createdAt: string;
}

export interface NeonPortalSnapshot {
  companies: Company[];
  businessUnits: BusinessUnit[];
  reports: Report[];
  users: NeonStoredUser[];
  preferences: Record<string, UserPreferences>;
  reportViewCounts: Record<string, ReportViewCounter>;
  reportViewEvents: Record<string, ReportViewEvent>;
  reportViewEventsMigrated: boolean;
}

type GlobalWithNeon = typeof globalThis & {
  __portalNeonClient__?: NeonQueryFunction<false, false>;
  __portalNeonUrl__?: string;
  __portalNeonSchemaPromise__?: Promise<void> | undefined;
  __portalNeonLastPruneMs__?: number;
};

const EVENT_PRUNE_INTERVAL_MS = 60 * 60 * 1000;

export function isNeonDbConfigured(): boolean {
  if (process.env["VITEST"]) return false;
  return Boolean((process.env["DATABASE_URL"] ?? "").trim());
}

function getSql(): NeonQueryFunction<false, false> {
  const url = (process.env["DATABASE_URL"] ?? "").trim();
  if (!url) {
    throw new Error("DATABASE_URL is not configured.");
  }
  const g = globalThis as GlobalWithNeon;
  if (!g.__portalNeonClient__ || g.__portalNeonUrl__ !== url) {
    g.__portalNeonClient__ = neon(url);
    g.__portalNeonUrl__ = url;
    g.__portalNeonSchemaPromise__ = undefined;
  }
  return g.__portalNeonClient__;
}

function sanitizeDbError(context: string, error: unknown): Error {
  console.error(`[neon-store] ${context} failed:`, error);
  return new Error("A database error occurred while processing the request.", { cause: error });
}

async function runSchemaAndSeed(): Promise<void> {
  const sql = getSql();

  await sql`
    CREATE TABLE IF NOT EXISTS portal_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS portal_companies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS portal_business_units (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL REFERENCES portal_companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_portal_business_units_company_id
      ON portal_business_units(company_id)
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS portal_categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    )
  `;
  await sql`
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
    )
  `;
  await sql`
    ALTER TABLE portal_reports
      ADD COLUMN IF NOT EXISTS icon TEXT NOT NULL DEFAULT ''
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_portal_reports_company_id
      ON portal_reports(company_id)
  `;
  await sql`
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
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_portal_users_lower_email
      ON portal_users(LOWER(email))
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS portal_user_preferences (
      user_id TEXT PRIMARY KEY REFERENCES portal_users(id) ON DELETE CASCADE,
      favourite_ids TEXT[] NOT NULL DEFAULT '{}',
      recent_ids TEXT[] NOT NULL DEFAULT '{}',
      selected_company_id TEXT NOT NULL DEFAULT '',
      selected_business_unit_id TEXT NOT NULL DEFAULT 'all',
      default_report_id TEXT NOT NULL DEFAULT ''
    )
  `;
  await sql`
    ALTER TABLE portal_user_preferences
      ADD COLUMN IF NOT EXISTS default_report_id TEXT NOT NULL DEFAULT ''
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS portal_report_view_counts (
      user_id TEXT NOT NULL REFERENCES portal_users(id) ON DELETE CASCADE,
      report_id TEXT NOT NULL REFERENCES portal_reports(id) ON DELETE CASCADE,
      view_count INTEGER NOT NULL DEFAULT 0,
      last_viewed_at TEXT NOT NULL,
      last_view_id TEXT NOT NULL,
      PRIMARY KEY (user_id, report_id)
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS portal_report_view_events (
      user_id TEXT NOT NULL REFERENCES portal_users(id) ON DELETE CASCADE,
      report_id TEXT NOT NULL REFERENCES portal_reports(id) ON DELETE CASCADE,
      view_id TEXT NOT NULL,
      viewed_at TEXT NOT NULL,
      PRIMARY KEY (user_id, report_id, view_id)
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_portal_report_view_events_viewed_at
      ON portal_report_view_events(viewed_at)
  `;

  const seededRows = (await sql`
    SELECT value FROM portal_meta WHERE key = 'seeded_v1' LIMIT 1
  `) as Array<{ value: string }>;

  if (seededRows.length === 0) {
    for (const company of INITIAL_COMPANIES) {
      await sql`
        INSERT INTO portal_companies (id, name)
        VALUES (${company.id}, ${company.name})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    for (const unit of INITIAL_BUSINESS_UNITS) {
      await sql`
        INSERT INTO portal_business_units (id, company_id, name)
        VALUES (${unit.id}, ${unit.companyId}, ${unit.name})
        ON CONFLICT (id) DO NOTHING
      `;
    }
    for (const report of INITIAL_REPORTS) {
      await sql`
        INSERT INTO portal_reports (
          id, name, description, category_id, company_id, business_unit_ids,
          icon, workspace_id, power_bi_report_id, public_embed_url, active, visible_roles, added_at
        )
        VALUES (
          ${report.id}, ${report.name}, ${report.description}, ${report.categoryId},
          ${report.companyId}, ${report.businessUnitIds}, ${report.icon ?? ""},
          ${report.workspaceId}, ${report.powerBiReportId}, ${report.publicEmbedUrl},
          ${report.active}, ${report.visibleRoles}, ${report.addedAt}
        )
        ON CONFLICT (id) DO NOTHING
      `;
    }
    await sql`
      INSERT INTO portal_meta (key, value)
      VALUES ('seeded_v1', 'true')
      ON CONFLICT (key) DO NOTHING
    `;
  }

  const categoryCountRows = (await sql`
    SELECT COUNT(*)::int AS count FROM portal_categories
  `) as Array<{ count: number }>;
  if (Number(categoryCountRows[0]?.count ?? 0) === 0) {
    for (const [index, category] of CATEGORIES.entries()) {
      await sql`
        INSERT INTO portal_categories (id, name, sort_order)
        VALUES (${category.id}, ${category.name}, ${index})
        ON CONFLICT (id) DO NOTHING
      `;
    }
  }
}

async function ensureSchema(): Promise<NeonQueryFunction<false, false>> {
  const sql = getSql();
  const g = globalThis as GlobalWithNeon;
  if (!g.__portalNeonSchemaPromise__) {
    g.__portalNeonSchemaPromise__ = runSchemaAndSeed().catch((err: unknown) => {
      g.__portalNeonSchemaPromise__ = undefined;
      throw sanitizeDbError("schema initialization", err);
    });
  }
  await g.__portalNeonSchemaPromise__;
  return sql;
}

function mapCompany(row: Record<string, unknown>): Company {
  return {
    id: String(row["id"]),
    name: String(row["name"]),
  };
}

function mapBusinessUnit(row: Record<string, unknown>): BusinessUnit {
  return {
    id: String(row["id"]),
    companyId: String(row["company_id"]),
    name: String(row["name"]),
  };
}

function mapCategory(row: Record<string, unknown>): Category {
  return {
    id: String(row["id"]),
    name: String(row["name"]),
  };
}

function mapReport(row: Record<string, unknown>): Report {
  return {
    id: String(row["id"]),
    name: String(row["name"]),
    description: String(row["description"] ?? ""),
    categoryId: String(row["category_id"]),
    companyId: String(row["company_id"]),
    businessUnitIds: Array.isArray(row["business_unit_ids"])
      ? row["business_unit_ids"].map(String)
      : [],
    icon: String(row["icon"] ?? ""),
    workspaceId: String(row["workspace_id"] ?? ""),
    powerBiReportId: String(row["power_bi_report_id"] ?? ""),
    publicEmbedUrl: String(row["public_embed_url"] ?? ""),
    active: Boolean(row["active"]),
    visibleRoles: Array.isArray(row["visible_roles"])
      ? (row["visible_roles"].map(String) as Role[])
      : [],
    addedAt: String(row["added_at"]),
  };
}

function mapUser(row: Record<string, unknown>): NeonStoredUser {
  return {
    id: String(row["id"]),
    authUserId: row["auth_user_id"] == null ? null : String(row["auth_user_id"]),
    name: String(row["name"]),
    email: String(row["email"]),
    role: String(row["role"]) as Role,
    isActive: Boolean(row["is_active"]),
    companyIds: Array.isArray(row["company_ids"]) ? row["company_ids"].map(String) : [],
    businessUnitIds: Array.isArray(row["business_unit_ids"])
      ? row["business_unit_ids"].map(String)
      : [],
    reportIds: Array.isArray(row["report_ids"]) ? row["report_ids"].map(String) : [],
    createdAt: String(row["created_at"]),
  };
}

function mapPreferences(row: Record<string, unknown>): UserPreferences {
  const defaultReportId = String(row["default_report_id"] ?? "");
  return {
    favouriteIds: Array.isArray(row["favourite_ids"]) ? row["favourite_ids"].map(String) : [],
    recentIds: Array.isArray(row["recent_ids"]) ? row["recent_ids"].map(String) : [],
    selectedCompanyId: String(row["selected_company_id"] ?? ""),
    selectedBusinessUnitId: String(row["selected_business_unit_id"] ?? ALL_BUSINESS_UNITS),
    ...(defaultReportId ? { defaultReportId } : {}),
  };
}

export async function neonCountUsers(): Promise<number> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`SELECT COUNT(*)::int AS count FROM portal_users`) as Array<{
      count: number;
    }>;
    return Number(rows[0]?.count ?? 0);
  } catch (err) {
    throw sanitizeDbError("count users", err);
  }
}

export async function neonFindUserCandidatesForIdentity(identity: {
  id: string;
  email: string;
}): Promise<NeonStoredUser[]> {
  try {
    const sql = await ensureSchema();
    const email = identity.email.trim().toLowerCase();
    const rows = (await sql`
      SELECT id, auth_user_id, name, email, role, is_active,
             company_ids, business_unit_ids, report_ids, created_at
      FROM portal_users
      WHERE auth_user_id = ${identity.id} OR LOWER(email) = ${email}
    `) as Array<Record<string, unknown>>;
    return rows.map(mapUser);
  } catch (err) {
    throw sanitizeDbError("find user for identity", err);
  }
}

export async function neonFindUserById(userId: string): Promise<NeonStoredUser | null> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT id, auth_user_id, name, email, role, is_active,
             company_ids, business_unit_ids, report_ids, created_at
      FROM portal_users
      WHERE id = ${userId}
      LIMIT 1
    `) as Array<Record<string, unknown>>;
    const row = rows[0];
    return row ? mapUser(row) : null;
  } catch (err) {
    throw sanitizeDbError("find user by id", err);
  }
}

export async function neonUserExistsByEmail(email: string): Promise<boolean> {
  try {
    const sql = await ensureSchema();
    const normalized = email.trim().toLowerCase();
    const rows = (await sql`
      SELECT 1 FROM portal_users WHERE LOWER(email) = ${normalized} LIMIT 1
    `) as Array<Record<string, unknown>>;
    return rows.length > 0;
  } catch (err) {
    throw sanitizeDbError("check user email", err);
  }
}

export async function neonFindReportById(reportId: string): Promise<Report | null> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT id, name, description, category_id, company_id, business_unit_ids,
             icon, workspace_id, power_bi_report_id, public_embed_url, active, visible_roles, added_at
      FROM portal_reports
      WHERE id = ${reportId}
      LIMIT 1
    `) as Array<Record<string, unknown>>;
    const row = rows[0];
    return row ? mapReport(row) : null;
  } catch (err) {
    throw sanitizeDbError("find report by id", err);
  }
}

export async function neonLoadCompanies(): Promise<Company[]> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT id, name FROM portal_companies ORDER BY name ASC
    `) as Array<Record<string, unknown>>;
    return rows.map(mapCompany);
  } catch (err) {
    throw sanitizeDbError("load companies", err);
  }
}

export async function neonLoadBusinessUnits(): Promise<BusinessUnit[]> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT id, company_id, name FROM portal_business_units ORDER BY name ASC
    `) as Array<Record<string, unknown>>;
    return rows.map(mapBusinessUnit);
  } catch (err) {
    throw sanitizeDbError("load business units", err);
  }
}

export async function neonCompanyExists(companyId: string): Promise<boolean> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT 1 FROM portal_companies WHERE id = ${companyId} LIMIT 1
    `) as Array<Record<string, unknown>>;
    return rows.length > 0;
  } catch (err) {
    throw sanitizeDbError("check company exists", err);
  }
}

export async function neonBusinessUnitExists(unitId: string): Promise<boolean> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT 1 FROM portal_business_units WHERE id = ${unitId} LIMIT 1
    `) as Array<Record<string, unknown>>;
    return rows.length > 0;
  } catch (err) {
    throw sanitizeDbError("check business unit exists", err);
  }
}

export async function neonLoadCategories(): Promise<Category[]> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT id, name FROM portal_categories ORDER BY sort_order ASC, name ASC
    `) as Array<Record<string, unknown>>;
    return rows.map(mapCategory);
  } catch (err) {
    throw sanitizeDbError("load categories", err);
  }
}

export async function neonSaveCategory(category: Category): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      INSERT INTO portal_categories (id, name, sort_order)
      VALUES (
        ${category.id},
        ${category.name},
        COALESCE((SELECT MAX(sort_order) + 1 FROM portal_categories), 0)
      )
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name
    `;
  } catch (err) {
    throw sanitizeDbError("save category", err);
  }
}

export async function neonCountReportsInCategory(categoryId: string): Promise<number> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT COUNT(*)::int AS count FROM portal_reports WHERE category_id = ${categoryId}
    `) as Array<{ count: number }>;
    return Number(rows[0]?.count ?? 0);
  } catch (err) {
    throw sanitizeDbError("count reports in category", err);
  }
}

export async function neonDeleteCategory(categoryId: string): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      DELETE FROM portal_categories WHERE id = ${categoryId}
    `;
  } catch (err) {
    throw sanitizeDbError("delete category", err);
  }
}

export async function neonLoadUserContextBundle(user: { id: string; role: Role }): Promise<{
  companies: Company[];
  businessUnits: BusinessUnit[];
  categories: Category[];
  reports: Report[];
  users: NeonStoredUser[];
  preferences: UserPreferences | null;
}> {
  try {
    const sql = await ensureSchema();
    const isAdmin = ADMIN_ROLES.includes(user.role);
    const [companyRows, buRows, categoryRows, reportRows, prefRows, userRows] = await Promise.all([
      sql`SELECT id, name FROM portal_companies ORDER BY name ASC`,
      sql`SELECT id, company_id, name FROM portal_business_units ORDER BY name ASC`,
      sql`SELECT id, name FROM portal_categories ORDER BY sort_order ASC, name ASC`,
      sql`
        SELECT id, name, description, category_id, company_id, business_unit_ids,
               icon, workspace_id, power_bi_report_id, public_embed_url, active, visible_roles, added_at
        FROM portal_reports
        ORDER BY added_at ASC, name ASC
      `,
      sql`
        SELECT favourite_ids, recent_ids, selected_company_id, selected_business_unit_id, default_report_id
        FROM portal_user_preferences
        WHERE user_id = ${user.id}
        LIMIT 1
      `,
      isAdmin
        ? sql`
            SELECT id, auth_user_id, name, email, role, is_active,
                   company_ids, business_unit_ids, report_ids, created_at
            FROM portal_users
            ORDER BY name ASC
          `
        : Promise.resolve([]),
    ]);

    const prefRow = (prefRows as Array<Record<string, unknown>>)[0];
    return {
      companies: (companyRows as Array<Record<string, unknown>>).map(mapCompany),
      businessUnits: (buRows as Array<Record<string, unknown>>).map(mapBusinessUnit),
      categories: (categoryRows as Array<Record<string, unknown>>).map(mapCategory),
      reports: (reportRows as Array<Record<string, unknown>>).map(mapReport),
      users: (userRows as Array<Record<string, unknown>>).map(mapUser),
      preferences: prefRow ? mapPreferences(prefRow) : null,
    };
  } catch (err) {
    throw sanitizeDbError("load user context", err);
  }
}

export async function neonLoadReportViewAudit(params: {
  range: ReportActivityRange;
  isSuperAdmin: boolean;
  companyIds: string[];
}): Promise<ReportViewAuditEntry[]> {
  if (!params.isSuperAdmin && params.companyIds.length === 0) {
    return [];
  }
  try {
    const sql = await ensureSchema();
    let rows: Array<Record<string, unknown>>;

    if (params.range === "all") {
      rows = (
        params.isSuperAdmin
          ? await sql`
              SELECT u.id AS user_id, u.name AS user_name, u.email AS user_email,
                     r.id AS report_id, r.name AS report_name,
                     c.view_count::int AS view_count, c.last_viewed_at
              FROM portal_report_view_counts c
              JOIN portal_users u ON u.id = c.user_id
              JOIN portal_reports r ON r.id = c.report_id
              ORDER BY c.last_viewed_at DESC
            `
          : await sql`
              SELECT u.id AS user_id, u.name AS user_name, u.email AS user_email,
                     r.id AS report_id, r.name AS report_name,
                     c.view_count::int AS view_count, c.last_viewed_at
              FROM portal_report_view_counts c
              JOIN portal_users u ON u.id = c.user_id
              JOIN portal_reports r ON r.id = c.report_id
              WHERE u.role <> 'Super Administrator'
                AND u.company_ids && ${params.companyIds}::text[]
                AND r.company_id = ANY(${params.companyIds}::text[])
              ORDER BY c.last_viewed_at DESC
            `
      ) as Array<Record<string, unknown>>;
    } else {
      const days = { week: 7, month: 30, quarter: 90 }[params.range];
      const nowMs = Date.now();
      const cutoffIso = new Date(nowMs - days * 24 * 60 * 60 * 1000).toISOString();
      const nowIso = new Date(nowMs).toISOString();

      rows = (
        params.isSuperAdmin
          ? await sql`
              SELECT u.id AS user_id, u.name AS user_name, u.email AS user_email,
                     r.id AS report_id, r.name AS report_name,
                     COUNT(*)::int AS view_count,
                     MAX(e.viewed_at) AS last_viewed_at
              FROM portal_report_view_events e
              JOIN portal_users u ON u.id = e.user_id
              JOIN portal_reports r ON r.id = e.report_id
              WHERE e.viewed_at >= ${cutoffIso}
                AND e.viewed_at <= ${nowIso}
              GROUP BY u.id, u.name, u.email, r.id, r.name
              ORDER BY last_viewed_at DESC
            `
          : await sql`
              SELECT u.id AS user_id, u.name AS user_name, u.email AS user_email,
                     r.id AS report_id, r.name AS report_name,
                     COUNT(*)::int AS view_count,
                     MAX(e.viewed_at) AS last_viewed_at
              FROM portal_report_view_events e
              JOIN portal_users u ON u.id = e.user_id
              JOIN portal_reports r ON r.id = e.report_id
              WHERE e.viewed_at >= ${cutoffIso}
                AND e.viewed_at <= ${nowIso}
                AND u.role <> 'Super Administrator'
                AND u.company_ids && ${params.companyIds}::text[]
                AND r.company_id = ANY(${params.companyIds}::text[])
              GROUP BY u.id, u.name, u.email, r.id, r.name
              ORDER BY last_viewed_at DESC
            `
      ) as Array<Record<string, unknown>>;
    }

    return rows.map((row) => ({
      userId: String(row["user_id"]),
      userName: String(row["user_name"]),
      userEmail: String(row["user_email"]),
      reportId: String(row["report_id"]),
      reportName: String(row["report_name"]),
      viewCount: Number(row["view_count"] ?? 0),
      lastViewedAt: String(row["last_viewed_at"]),
    }));
  } catch (err) {
    throw sanitizeDbError("load report view audit", err);
  }
}

export async function neonLoadSnapshot(): Promise<NeonPortalSnapshot> {
  try {
    const sql = await ensureSchema();
    const [companyRows, buRows, reportRows, userRows, prefRows, countRows, eventRows] =
      await Promise.all([
        sql`SELECT id, name FROM portal_companies ORDER BY name ASC`,
        sql`SELECT id, company_id, name FROM portal_business_units ORDER BY name ASC`,
        sql`
          SELECT id, name, description, category_id, company_id, business_unit_ids,
                 icon, workspace_id, power_bi_report_id, public_embed_url, active, visible_roles, added_at
          FROM portal_reports
          ORDER BY added_at ASC, name ASC
        `,
        sql`
          SELECT id, auth_user_id, name, email, role, is_active,
                 company_ids, business_unit_ids, report_ids, created_at
          FROM portal_users
          ORDER BY name ASC
        `,
        sql`
          SELECT user_id, favourite_ids, recent_ids, selected_company_id, selected_business_unit_id, default_report_id
          FROM portal_user_preferences
        `,
        sql`
          SELECT user_id, report_id, view_count, last_viewed_at, last_view_id
          FROM portal_report_view_counts
        `,
        sql`
          SELECT user_id, report_id, view_id, viewed_at
          FROM portal_report_view_events
        `,
      ]);

    const preferences: Record<string, UserPreferences> = {};
    for (const row of prefRows as Array<Record<string, unknown>>) {
      const userId = String(row["user_id"]);
      preferences[userId] = mapPreferences(row);
    }

    const reportViewCounts: Record<string, ReportViewCounter> = {};
    for (const row of countRows as Array<Record<string, unknown>>) {
      const userId = String(row["user_id"]);
      const reportId = String(row["report_id"]);
      reportViewCounts[JSON.stringify([userId, reportId])] = {
        userId,
        reportId,
        viewCount: Number(row["view_count"] ?? 0),
        lastViewedAt: String(row["last_viewed_at"]),
        lastViewId: String(row["last_view_id"]),
      };
    }

    const reportViewEvents: Record<string, ReportViewEvent> = {};
    for (const row of eventRows as Array<Record<string, unknown>>) {
      const userId = String(row["user_id"]);
      const reportId = String(row["report_id"]);
      const viewId = String(row["view_id"]);
      reportViewEvents[JSON.stringify([userId, reportId, viewId])] = {
        userId,
        reportId,
        viewedAt: String(row["viewed_at"]),
      };
    }

    return {
      companies: (companyRows as Array<Record<string, unknown>>).map(mapCompany),
      businessUnits: (buRows as Array<Record<string, unknown>>).map(mapBusinessUnit),
      reports: (reportRows as Array<Record<string, unknown>>).map(mapReport),
      users: (userRows as Array<Record<string, unknown>>).map(mapUser),
      preferences,
      reportViewCounts,
      reportViewEvents,
      reportViewEventsMigrated: true,
    };
  } catch (err) {
    throw sanitizeDbError("load snapshot", err);
  }
}

export async function neonInsertUser(user: NeonStoredUser): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      INSERT INTO portal_users (
        id, auth_user_id, name, email, role, is_active,
        company_ids, business_unit_ids, report_ids, created_at
      )
      VALUES (
        ${user.id}, ${user.authUserId}, ${user.name}, ${user.email}, ${user.role},
        ${user.isActive}, ${user.companyIds}, ${user.businessUnitIds}, ${user.reportIds},
        ${user.createdAt}
      )
    `;
  } catch (err) {
    throw sanitizeDbError("insert user", err);
  }
}

export async function neonClaimInitialSuperAdmin(user: NeonStoredUser): Promise<boolean> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      INSERT INTO portal_users (
        id, auth_user_id, name, email, role, is_active,
        company_ids, business_unit_ids, report_ids, created_at
      )
      SELECT
        ${user.id}, ${user.authUserId}, ${user.name}, ${user.email}, ${user.role},
        ${user.isActive}, ${user.companyIds}, ${user.businessUnitIds}, ${user.reportIds},
        ${user.createdAt}
      WHERE NOT EXISTS (SELECT 1 FROM portal_users)
      RETURNING id
    `) as Array<{ id: string }>;
    return rows.length > 0;
  } catch (err) {
    throw sanitizeDbError("claim initial super admin", err);
  }
}

export async function neonLinkAuthUserId(userId: string, authUserId: string): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      UPDATE portal_users
      SET auth_user_id = ${authUserId}
      WHERE id = ${userId} AND auth_user_id IS NULL
    `;
  } catch (err) {
    throw sanitizeDbError("link auth user id", err);
  }
}

export async function neonUpdateUser(user: NeonStoredUser): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      UPDATE portal_users
      SET name = ${user.name},
          role = ${user.role},
          is_active = ${user.isActive},
          company_ids = ${user.companyIds},
          business_unit_ids = ${user.businessUnitIds},
          report_ids = ${user.reportIds}
      WHERE id = ${user.id}
    `;
  } catch (err) {
    throw sanitizeDbError("update user", err);
  }
}

export async function neonDeactivateUser(userId: string): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      UPDATE portal_users
      SET is_active = FALSE
      WHERE id = ${userId}
    `;
  } catch (err) {
    throw sanitizeDbError("deactivate user", err);
  }
}

export async function neonUpsertReport(report: Report): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      INSERT INTO portal_reports (
        id, name, description, category_id, company_id, business_unit_ids,
        icon, workspace_id, power_bi_report_id, public_embed_url, active, visible_roles, added_at
      )
      VALUES (
        ${report.id}, ${report.name}, ${report.description}, ${report.categoryId},
        ${report.companyId}, ${report.businessUnitIds}, ${report.icon ?? ""},
        ${report.workspaceId}, ${report.powerBiReportId}, ${report.publicEmbedUrl},
        ${report.active}, ${report.visibleRoles}, ${report.addedAt}
      )
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description,
        category_id = EXCLUDED.category_id,
        company_id = EXCLUDED.company_id,
        business_unit_ids = EXCLUDED.business_unit_ids,
        icon = EXCLUDED.icon,
        workspace_id = EXCLUDED.workspace_id,
        power_bi_report_id = EXCLUDED.power_bi_report_id,
        public_embed_url = EXCLUDED.public_embed_url,
        active = EXCLUDED.active,
        visible_roles = EXCLUDED.visible_roles,
        added_at = EXCLUDED.added_at
    `;
  } catch (err) {
    throw sanitizeDbError("save report", err);
  }
}

export async function neonDeleteReport(reportId: string): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      DELETE FROM portal_reports WHERE id = ${reportId}
    `;
    await sql`
      UPDATE portal_users
      SET report_ids = array_remove(report_ids, ${reportId})
      WHERE ${reportId} = ANY(report_ids)
    `;
    await sql`
      UPDATE portal_user_preferences
      SET favourite_ids = array_remove(favourite_ids, ${reportId}),
          recent_ids = array_remove(recent_ids, ${reportId})
      WHERE ${reportId} = ANY(favourite_ids) OR ${reportId} = ANY(recent_ids)
    `;
  } catch (err) {
    throw sanitizeDbError("delete report", err);
  }
}

export async function neonAddCompany(company: Company): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      INSERT INTO portal_companies (id, name)
      VALUES (${company.id}, ${company.name})
      ON CONFLICT (id) DO NOTHING
    `;
  } catch (err) {
    throw sanitizeDbError("add company", err);
  }
}

export async function neonUpdateCompany(company: Company): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      UPDATE portal_companies SET name = ${company.name} WHERE id = ${company.id}
    `;
  } catch (err) {
    throw sanitizeDbError("update company", err);
  }
}

export async function neonCountBusinessUnitsInCompany(companyId: string): Promise<number> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT COUNT(*)::int AS count FROM portal_business_units WHERE company_id = ${companyId}
    `) as Array<{ count: number }>;
    return Number(rows[0]?.count ?? 0);
  } catch (err) {
    throw sanitizeDbError("count business units in company", err);
  }
}

export async function neonCountReportsInCompany(companyId: string): Promise<number> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT COUNT(*)::int AS count FROM portal_reports WHERE company_id = ${companyId}
    `) as Array<{ count: number }>;
    return Number(rows[0]?.count ?? 0);
  } catch (err) {
    throw sanitizeDbError("count reports in company", err);
  }
}

export async function neonDeleteCompany(companyId: string): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      DELETE FROM portal_companies WHERE id = ${companyId}
    `;
    await sql`
      UPDATE portal_users
      SET company_ids = array_remove(company_ids, ${companyId})
      WHERE ${companyId} = ANY(company_ids)
    `;
  } catch (err) {
    throw sanitizeDbError("delete company", err);
  }
}

export async function neonAddBusinessUnit(unit: BusinessUnit): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      INSERT INTO portal_business_units (id, company_id, name)
      VALUES (${unit.id}, ${unit.companyId}, ${unit.name})
      ON CONFLICT (id) DO NOTHING
    `;
  } catch (err) {
    throw sanitizeDbError("add business unit", err);
  }
}

export async function neonFindBusinessUnitById(unitId: string): Promise<BusinessUnit | null> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT id, company_id, name FROM portal_business_units WHERE id = ${unitId} LIMIT 1
    `) as Array<Record<string, unknown>>;
    const row = rows[0];
    return row ? mapBusinessUnit(row) : null;
  } catch (err) {
    throw sanitizeDbError("find business unit", err);
  }
}

export async function neonUpdateBusinessUnit(unit: BusinessUnit): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      UPDATE portal_business_units
      SET name = ${unit.name}
      WHERE id = ${unit.id}
    `;
  } catch (err) {
    throw sanitizeDbError("update business unit", err);
  }
}

export async function neonCountReportsInBusinessUnit(unitId: string): Promise<number> {
  try {
    const sql = await ensureSchema();
    const rows = (await sql`
      SELECT COUNT(*)::int AS count FROM portal_reports WHERE ${unitId} = ANY(business_unit_ids)
    `) as Array<{ count: number }>;
    return Number(rows[0]?.count ?? 0);
  } catch (err) {
    throw sanitizeDbError("count reports in business unit", err);
  }
}

export async function neonDeleteBusinessUnit(unitId: string): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      DELETE FROM portal_business_units WHERE id = ${unitId}
    `;
    await sql`
      UPDATE portal_users
      SET business_unit_ids = array_remove(business_unit_ids, ${unitId})
      WHERE ${unitId} = ANY(business_unit_ids)
    `;
  } catch (err) {
    throw sanitizeDbError("delete business unit", err);
  }
}

export async function neonSavePreferences(userId: string, prefs: UserPreferences): Promise<void> {
  try {
    const sql = await ensureSchema();
    await sql`
      INSERT INTO portal_user_preferences (
        user_id, favourite_ids, recent_ids, selected_company_id, selected_business_unit_id, default_report_id
      )
      VALUES (
        ${userId}, ${prefs.favouriteIds}, ${prefs.recentIds},
        ${prefs.selectedCompanyId}, ${prefs.selectedBusinessUnitId}, ${prefs.defaultReportId ?? ""}
      )
      ON CONFLICT (user_id) DO UPDATE SET
        favourite_ids = EXCLUDED.favourite_ids,
        recent_ids = EXCLUDED.recent_ids,
        selected_company_id = EXCLUDED.selected_company_id,
        selected_business_unit_id = EXCLUDED.selected_business_unit_id,
        default_report_id = EXCLUDED.default_report_id
    `;
  } catch (err) {
    throw sanitizeDbError("save preferences", err);
  }
}

export async function neonRecordReportView(input: {
  userId: string;
  reportId: string;
  viewId: string;
  viewedAt: string;
  retentionCutoffIso: string;
}): Promise<boolean> {
  try {
    const sql = await ensureSchema();
    const inserted = (await sql`
      INSERT INTO portal_report_view_events (user_id, report_id, view_id, viewed_at)
      VALUES (${input.userId}, ${input.reportId}, ${input.viewId}, ${input.viewedAt})
      ON CONFLICT (user_id, report_id, view_id) DO NOTHING
      RETURNING view_id
    `) as Array<{ view_id: string }>;

    if (inserted.length === 0) return false;

    await sql`
      INSERT INTO portal_report_view_counts (user_id, report_id, view_count, last_viewed_at, last_view_id)
      VALUES (${input.userId}, ${input.reportId}, 1, ${input.viewedAt}, ${input.viewId})
      ON CONFLICT (user_id, report_id) DO UPDATE SET
        view_count = portal_report_view_counts.view_count + 1,
        last_viewed_at = EXCLUDED.last_viewed_at,
        last_view_id = EXCLUDED.last_view_id
    `;

    const g = globalThis as GlobalWithNeon;
    const nowMs = Date.now();
    if (
      !g.__portalNeonLastPruneMs__ ||
      nowMs - g.__portalNeonLastPruneMs__ >= EVENT_PRUNE_INTERVAL_MS
    ) {
      g.__portalNeonLastPruneMs__ = nowMs;
      await sql`
        DELETE FROM portal_report_view_events
        WHERE viewed_at < ${input.retentionCutoffIso}
      `;
    }

    return true;
  } catch (err) {
    throw sanitizeDbError("record report view", err);
  }
}
