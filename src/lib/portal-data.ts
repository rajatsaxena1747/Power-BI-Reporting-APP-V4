// Sample portal metadata for Phase 1. Real data moves to the backend in later phases.

export const ROLES = [
  "Super Administrator",
  "Company Administrator",
  "Business Unit Manager",
  "Department Manager",
  "Report Viewer",
] as const;
export type Role = (typeof ROLES)[number];

export const ADMIN_ROLES: readonly Role[] = ["Super Administrator", "Company Administrator"];

const ROLE_PRIORITY: readonly Role[] = [
  "Super Administrator",
  "Company Administrator",
  "Business Unit Manager",
  "Department Manager",
  "Report Viewer",
];

const ROLE_ALIASES: Record<string, Role> = {
  super_admin: "Super Administrator",
  superadmin: "Super Administrator",
  super_administrator: "Super Administrator",
  "super administrator": "Super Administrator",
  admin: "Company Administrator",
  company_admin: "Company Administrator",
  companyadmin: "Company Administrator",
  company_administrator: "Company Administrator",
  "company administrator": "Company Administrator",
  business_unit_manager: "Business Unit Manager",
  "business unit manager": "Business Unit Manager",
  bu_manager: "Business Unit Manager",
  department_manager: "Department Manager",
  "department manager": "Department Manager",
  viewer: "Report Viewer",
  report_viewer: "Report Viewer",
  "report viewer": "Report Viewer",
  user: "Report Viewer",
};

/** Maps a database role string (e.g. "super_admin", "admin", "viewer") to a canonical Role. */
export function normalizePortalRole(raw: unknown): Role | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!cleaned) return null;
  const alias = ROLE_ALIASES[cleaned] ?? ROLE_ALIASES[cleaned.replace(/ /g, "_")];
  if (alias) return alias;
  return ROLES.find((r) => r.toLowerCase() === cleaned) ?? null;
}

/** Converts a canonical Role to a compact database role identifier when writing to user_roles. */
export function roleToDbSlug(role: Role): string {
  switch (role) {
    case "Super Administrator":
      return "super_admin";
    case "Company Administrator":
      return "admin";
    case "Business Unit Manager":
      return "business_unit_manager";
    case "Department Manager":
      return "department_manager";
    case "Report Viewer":
      return "viewer";
  }
}

export function pickPrimaryRole(roles: readonly Role[]): Role | null {
  for (const candidate of ROLE_PRIORITY) {
    if (roles.includes(candidate)) return candidate;
  }
  return null;
}

export function isSuperAdminRole(role: Role | null | undefined): boolean {
  return role === "Super Administrator";
}

export interface Company {
  id: string;
  name: string;
}
export interface BusinessUnit {
  id: string;
  companyId: string;
  name: string;
}
export interface Category {
  id: string;
  name: string;
}
export const REPORT_ICON_IDS = [
  "bar-chart",
  "line-chart",
  "pie-chart",
  "trending-up",
  "activity",
  "gauge",
  "file-bar-chart",
  "file-spreadsheet",
  "table",
  "database",
  "boxes",
  "shopping-cart",
  "landmark",
  "wallet",
  "factory",
  "shield-check",
  "truck",
  "briefcase",
  "users",
  "target",
  "calendar",
  "globe",
  "layers",
  "package",
] as const;
export type ReportIconId = (typeof REPORT_ICON_IDS)[number];

export interface Report {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  companyId: string;
  businessUnitIds: string[];
  /** Optional custom icon ID from REPORT_ICON_IDS. Empty uses the category default icon. */
  icon?: string | undefined;
  /** Power BI workspace (group) ID. Empty until the report is connected. */
  workspaceId: string;
  /** Power BI report ID. Empty until the report is connected. */
  powerBiReportId: string;
  /**
   * Power BI "Publish to web" link. Anyone holding it can open the report without signing in,
   * so it is only for dummy or non-confidential reports. Empty for securely embedded reports.
   */
  publicEmbedUrl: string;
  active: boolean;
  visibleRoles: Role[];
  addedAt: string;
}
export interface PortalUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  companyIds: string[];
  businessUnitIds: string[];
  reportIds: string[];
}

export interface AuthUserProfile {
  id: string;
  name: string;
  email: string;
  role: Role;
  roles: Role[];
  isActive: boolean;
  companyIds: string[];
  businessUnitIds: string[];
  reportIds: string[];
}

export interface UserPreferences {
  favouriteIds: string[];
  recentIds: string[];
  selectedCompanyId: string;
  selectedBusinessUnitId: string;
  defaultReportId?: string;
}

export interface ReportViewCounter {
  userId: string;
  reportId: string;
  viewCount: number;
  lastViewedAt: string;
  lastViewId: string;
}

export const REPORT_ACTIVITY_RANGES = ["week", "month", "quarter", "all"] as const;
export type ReportActivityRange = (typeof REPORT_ACTIVITY_RANGES)[number];

export interface ReportViewEvent {
  userId: string;
  reportId: string;
  viewedAt: string;
}

export interface ReportViewSummary {
  userId: string;
  reportId: string;
  viewCount: number;
  lastViewedAt: string;
}

export function backfillMissingReportViewEvents(
  counters: Record<string, ReportViewCounter>,
  events: Record<string, ReportViewEvent>,
  cutoffMs: number,
): Record<string, ReportViewEvent> {
  const backfilled = { ...events };
  const eventCounts = new Map<string, number>();

  for (const event of Object.values(events)) {
    const key = JSON.stringify([event.userId, event.reportId]);
    eventCounts.set(key, (eventCounts.get(key) ?? 0) + 1);
  }

  for (const counter of Object.values(counters)) {
    const key = JSON.stringify([counter.userId, counter.reportId]);
    const missingViews = Math.max(0, counter.viewCount - (eventCounts.get(key) ?? 0));
    const lastViewedAtMs = Date.parse(counter.lastViewedAt);
    if (missingViews === 0 || !Number.isFinite(lastViewedAtMs) || lastViewedAtMs < cutoffMs) {
      continue;
    }

    for (let index = 0; index < missingViews; index += 1) {
      const viewId = `legacy-${counter.lastViewId}-${index}`;
      const eventKey = JSON.stringify([counter.userId, counter.reportId, viewId]);
      backfilled[eventKey] = {
        userId: counter.userId,
        reportId: counter.reportId,
        viewedAt: counter.lastViewedAt,
      };
    }
  }

  return backfilled;
}

export interface ReportViewAuditEntry {
  userId: string;
  userName: string;
  userEmail: string;
  reportId: string;
  reportName: string;
  viewCount: number;
  lastViewedAt: string;
}

export function summarizeReportViewEvents(
  events: ReportViewEvent[],
  range: Exclude<ReportActivityRange, "all">,
  now: Date = new Date(),
): ReportViewSummary[] {
  const days = { week: 7, month: 30, quarter: 90 }[range];
  const nowMs = now.getTime();
  const cutoffMs = nowMs - days * 24 * 60 * 60 * 1000;
  const summaries = new Map<string, ReportViewSummary>();

  for (const event of events) {
    const viewedAtMs = Date.parse(event.viewedAt);
    if (!Number.isFinite(viewedAtMs) || viewedAtMs < cutoffMs || viewedAtMs > nowMs) continue;

    const key = JSON.stringify([event.userId, event.reportId]);
    const current = summaries.get(key);
    summaries.set(key, {
      userId: event.userId,
      reportId: event.reportId,
      viewCount: (current?.viewCount ?? 0) + 1,
      lastViewedAt:
        current && current.lastViewedAt > event.viewedAt ? current.lastViewedAt : event.viewedAt,
    });
  }

  return [...summaries.values()].sort((a, b) => b.lastViewedAt.localeCompare(a.lastViewedAt));
}

export function incrementReportViewCounter(
  current: ReportViewCounter | undefined,
  input: { userId: string; reportId: string; viewId: string; viewedAt: string },
): ReportViewCounter {
  if (current?.lastViewId === input.viewId) return current;
  return {
    userId: input.userId,
    reportId: input.reportId,
    viewCount: (current?.viewCount ?? 0) + 1,
    lastViewedAt: input.viewedAt,
    lastViewId: input.viewId,
  };
}

export interface PortalContextPayload {
  status: "authenticated" | "denied";
  code?: "NO_PROFILE" | "ACCOUNT_INACTIVE" | "NO_ROLE";
  message?: string;
  user?: AuthUserProfile;
  companies?: Company[];
  businessUnits?: BusinessUnit[];
  categories?: Category[];
  reports?: Report[];
  users?: PortalUser[];
  preferences?: UserPreferences;
}

export const ALL_BUSINESS_UNITS = "all";

export const CATEGORIES: Category[] = [
  { id: "sales", name: "Sales Reports" },
  { id: "inventory", name: "Inventory Reports" },
  { id: "procurement", name: "Procurement Reports" },
  { id: "finance", name: "Finance Reports" },
  { id: "production", name: "Production Reports" },
  { id: "quality", name: "Quality Control Reports" },
  { id: "distribution", name: "Distribution Reports" },
  { id: "management", name: "Management Reports" },
];

export const INITIAL_COMPANIES: Company[] = [{ id: "bbpl", name: "Brindavan Beverages Pvt Ltd." }];

export const INITIAL_BUSINESS_UNITS: BusinessUnit[] = [
  { id: "le2", companyId: "bbpl", name: "LE2" },
  { id: "brly", companyId: "bbpl", name: "BRLY" },
];

function sample(
  id: string,
  name: string,
  categoryId: string,
  description: string,
  addedAt: string,
  visibleRoles: Role[] = [...ROLES],
): Report {
  return {
    id,
    name,
    description,
    categoryId,
    companyId: "bbpl",
    businessUnitIds: ["le2", "brly"],
    workspaceId: "",
    powerBiReportId: "",
    publicEmbedUrl: "",
    active: true,
    visibleRoles,
    addedAt,
  };
}

const MANAGERS: Role[] = ROLES.filter((r) => r !== "Report Viewer");

export const INITIAL_REPORTS: Report[] = [
  sample(
    "sales-dashboard",
    "Sales Dashboard",
    "sales",
    "Overall sales performance at a glance.",
    "2026-11-03",
  ),
  sample(
    "customer-sales",
    "Customer Sales",
    "sales",
    "Sales broken down by customer.",
    "2026-11-03",
  ),
  sample(
    "distributor-performance",
    "Distributor Performance",
    "sales",
    "Performance of each distributor.",
    "2026-11-10",
  ),
  sample(
    "sales-register",
    "Sales Register",
    "sales",
    "Detailed register of sales invoices.",
    "2026-11-10",
  ),
  {
    ...sample(
      "sale-comparison-dashboard",
      "Sale Comparison Dashboard",
      "sales",
      "Dummy report comparing sales across periods.",
      "2026-12-18",
    ),
    publicEmbedUrl:
      "https://app.powerbi.com/view?r=eyJrIjoiMWRhYzA5ZjItMzg5MC00NmNlLTk2MmUtNTBkNDUxODU3OWM5IiwidCI6ImQ4ZDk5ZTliLTAwZTQtNDQxMi05YjQ5LThmODJmNTI5ZmEyOCJ9",
  },
  sample(
    "inventory-dashboard",
    "Inventory Dashboard",
    "inventory",
    "Stock position across locations.",
    "2026-11-17",
  ),
  sample(
    "inventory-ageing",
    "Inventory Ageing",
    "inventory",
    "Stock held, grouped by age.",
    "2026-11-17",
  ),
  sample(
    "stock-movement",
    "Stock Movement",
    "inventory",
    "Inward and outward stock movements.",
    "2026-11-24",
  ),
  sample(
    "inventory-valuation",
    "Inventory Valuation",
    "inventory",
    "Value of stock on hand.",
    "2026-11-24",
  ),
  sample(
    "customer-trial-balance",
    "Customer Trial Balance",
    "finance",
    "Trial balance by customer account.",
    "2026-12-01",
    MANAGERS,
  ),
  sample(
    "outstanding-receivables",
    "Outstanding Receivables",
    "finance",
    "Amounts due from customers.",
    "2026-12-08",
    MANAGERS,
  ),
  sample("payables", "Payables", "finance", "Amounts due to suppliers.", "2026-12-08", MANAGERS),
];

/**
 * Reads a Power BI "Publish to web" link from a pasted link or pasted iframe code.
 * Returns "" unless it is an https://app.powerbi.com/view link, so no other site can be framed.
 */
export function parsePublicEmbedUrl(input: string): string {
  const text = input.trim();
  const fromIframe = /src\s*=\s*["']([^"']+)["']/i.exec(text)?.[1];
  const candidate = (fromIframe ?? text).replaceAll("&amp;", "&");
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return "";
  }
  const ok =
    url.protocol === "https:" &&
    url.hostname === "app.powerbi.com" &&
    url.pathname === "/view" &&
    Boolean(url.searchParams.get("r"));
  return ok ? url.toString() : "";
}

export interface PowerBiEmbedConfig {
  reportId: string;
  powerBiReportId: string;
  embedUrl: string;
  embedToken: string;
  tokenType: "Embed";
  expiration: string;
}

const GUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns true when the value is a valid RFC 4122 / Microsoft GUID. */
export function isGuid(value: string): boolean {
  return GUID_PATTERN.test(value.trim());
}

/** Validates that a Power BI embed URL returned by Microsoft belongs to https://app.powerbi.com. */
export function isValidPowerBiEmbedUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (
      url.protocol === "https:" &&
      (url.hostname === "app.powerbi.com" || url.hostname.endsWith(".powerbi.com")) &&
      url.pathname.startsWith("/reportEmbed")
    );
  } catch {
    return false;
  }
}

export function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** Active reports a role may see. Administrators see every active report. */
export function accessibleFor(reports: Report[], role: Role): Report[] {
  const admin = ADMIN_ROLES.includes(role);
  return reports.filter((r) => r.active && (admin || r.visibleRoles.includes(role)));
}

/**
 * Checks whether an authenticated, active user may access a given report based on:
 * - active report status
 * - role (Super Administrator sees all active reports; Company Administrator sees active reports in their assigned companies)
 * - assigned companies and business units
 * - explicit reportIds when configured, or visibleRoles otherwise
 */
export function canAccessReport(
  report: Report,
  user: Pick<AuthUserProfile, "isActive" | "role" | "companyIds" | "businessUnitIds" | "reportIds">,
): boolean {
  if (!user.isActive || !report.active) return false;
  if (user.role === "Super Administrator") return true;
  if (!user.companyIds.includes(report.companyId)) return false;
  if (
    user.businessUnitIds.length > 0 &&
    report.businessUnitIds.length > 0 &&
    !report.businessUnitIds.some((buId) => user.businessUnitIds.includes(buId))
  ) {
    return false;
  }
  if (user.role === "Company Administrator") return true;
  if (user.reportIds.length > 0) {
    return user.reportIds.includes(report.id);
  }
  return report.visibleRoles.includes(user.role);
}

/** Filters active reports by full user authorization (role + company + business unit + reportIds). */
export function accessibleForUser(
  reports: Report[],
  user: Pick<AuthUserProfile, "isActive" | "role" | "companyIds" | "businessUnitIds" | "reportIds">,
): Report[] {
  return reports.filter((r) => canAccessReport(r, user));
}

/**
 * Validates post-login redirect targets so only safe internal portal routes are accepted.
 * Auth pages and external URLs fall back to "/".
 */
export function sanitizeRedirectPath(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/";
  }
  if (
    trimmed === "/login" ||
    trimmed.startsWith("/login?") ||
    trimmed === "/forgot-password" ||
    trimmed.startsWith("/forgot-password?") ||
    trimmed === "/reset-password" ||
    trimmed.startsWith("/reset-password?")
  ) {
    return "/";
  }
  return trimmed;
}

/** Narrows reports to one company and, unless "all", one business unit. */
export function inScope(reports: Report[], companyId: string, businessUnitId: string): Report[] {
  return reports.filter(
    (r) =>
      r.companyId === companyId &&
      (businessUnitId === ALL_BUSINESS_UNITS || r.businessUnitIds.includes(businessUnitId)),
  );
}

/** Reports whose name or description contains the search text; blank text keeps all. */
export function searchReports(reports: Report[], text: string): Report[] {
  const term = text.trim().toLowerCase();
  if (!term) return reports;
  return reports.filter(
    (r) => r.name.toLowerCase().includes(term) || r.description.toLowerCase().includes(term),
  );
}

export const REPORT_SORTS = [
  { id: "default", label: "Default order" },
  { id: "name", label: "Name (A to Z)" },
  { id: "newest", label: "Newest first" },
] as const;

/** Orders reports by name or by date added (newest first); any other value keeps the given order. */
export function sortReports(reports: Report[], sort: string): Report[] {
  if (sort === "name") return [...reports].sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "newest") {
    return [...reports].sort(
      (a, b) => b.addedAt.localeCompare(a.addedAt) || a.name.localeCompare(b.name),
    );
  }
  return reports;
}
