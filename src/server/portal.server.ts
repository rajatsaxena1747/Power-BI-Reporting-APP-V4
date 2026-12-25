import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRemoteJWKSet, jwtVerify, type RemoteJWKSet } from "jose";
import { z } from "zod";

import { findPortalProfileForIdentity, type PortalAuthIdentity } from "@/lib/portal-auth";
import { isNeonAuthConfiguredOnServer, verifyLocalAuthToken } from "./local-auth.server";
import {
  isNeonDbConfigured,
  neonAddBusinessUnit,
  neonAddCompany,
  neonBusinessUnitExists,
  neonClaimInitialSuperAdmin,
  neonCompanyExists,
  neonCountBusinessUnitsInCompany,
  neonCountReportsInBusinessUnit,
  neonCountReportsInCategory,
  neonCountReportsInCompany,
  neonCountUsers,
  neonDeactivateUser,
  neonDeleteBusinessUnit,
  neonDeleteCategory,
  neonDeleteCompany,
  neonDeleteReport,
  neonFindBusinessUnitById,
  neonFindReportById,
  neonFindUserById,
  neonFindUserCandidatesForIdentity,
  neonInsertUser,
  neonLinkAuthUserId,
  neonLoadBusinessUnits,
  neonLoadCategories,
  neonLoadCompanies,
  neonLoadReportViewAudit,
  neonLoadUserContextBundle,
  neonRecordReportView,
  neonSaveCategory,
  neonSavePreferences,
  neonUpdateBusinessUnit,
  neonUpdateCompany,
  neonUpdateUser,
  neonUpsertReport,
  neonUserExistsByEmail,
} from "./neon-store.server";
import {
  ALL_BUSINESS_UNITS,
  CATEGORIES,
  INITIAL_BUSINESS_UNITS,
  INITIAL_COMPANIES,
  INITIAL_REPORTS,
  REPORT_ACTIVITY_RANGES,
  REPORT_ICON_IDS,
  ROLES,
  canAccessReport,
  isGuid,
  isSuperAdminRole,
  backfillMissingReportViewEvents,
  incrementReportViewCounter,
  parsePublicEmbedUrl,
  summarizeReportViewEvents,
  type AuthUserProfile,
  type BusinessUnit,
  type Category,
  type Company,
  type PortalContextPayload,
  type PortalUser,
  type ReportActivityRange,
  type ReportViewAuditEntry,
  type ReportViewCounter,
  type ReportViewEvent,
  type Report,
  type ReportViewSummary,
  type Role,
  type UserPreferences,
} from "@/lib/portal-data";

export class PortalAuthError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 401, code = "UNAUTHORIZED") {
    super(message);
    this.name = "PortalAuthError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

interface StoredUser {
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

type StoredUserOnDisk = StoredUser & {
  passwordHash?: string | null;
  sessionVersion?: number;
  resetTokenHash?: string | null;
  resetTokenExpiresAt?: number | null;
};

interface StoredData {
  companies: Company[];
  businessUnits: BusinessUnit[];
  categories: Category[];
  reports: Report[];
  users: StoredUser[];
  preferences: Record<string, UserPreferences>;
  reportViewCounts: Record<string, ReportViewCounter>;
  reportViewEvents: Record<string, ReportViewEvent>;
  reportViewEventsMigrated: boolean;
}

const STORE_DIR = path.resolve(process.cwd(), ".portal-data");
const STORE_PATH = path.resolve(STORE_DIR, "portal-store.json");
const REPORT_VIEW_EVENT_RETENTION_DAYS = 90;

let cachedStore: StoredData | null = null;
let neonJwks: RemoteJWKSet | null = null;
let neonAuthBaseUrl: string | null = null;

function createDefaultStore(): StoredData {
  return {
    companies: structuredClone(INITIAL_COMPANIES),
    businessUnits: structuredClone(INITIAL_BUSINESS_UNITS),
    categories: structuredClone(CATEGORIES),
    reports: structuredClone(INITIAL_REPORTS),
    users: [],
    preferences: {},
    reportViewCounts: {},
    reportViewEvents: {},
    reportViewEventsMigrated: true,
  };
}

function loadStore(): StoredData {
  if (cachedStore) return cachedStore;

  if (fs.existsSync(STORE_PATH)) {
    let parsed: Partial<StoredData>;
    try {
      parsed = JSON.parse(fs.readFileSync(STORE_PATH, "utf8")) as Partial<StoredData>;
    } catch (error) {
      throw new Error("Portal data store is not valid JSON.", { cause: error });
    }
    if (
      !Array.isArray(parsed.companies) ||
      !Array.isArray(parsed.businessUnits) ||
      !Array.isArray(parsed.reports) ||
      !Array.isArray(parsed.users)
    ) {
      throw new Error("Portal data store has an invalid structure.");
    }

    let removedLegacyCredentials = false;
    const needsReportViewBackfill = parsed.reportViewEventsMigrated !== true;
    const users = (parsed.users as StoredUserOnDisk[]).map((storedUser) => {
      if (
        "passwordHash" in storedUser ||
        "sessionVersion" in storedUser ||
        "resetTokenHash" in storedUser ||
        "resetTokenExpiresAt" in storedUser
      ) {
        removedLegacyCredentials = true;
      }
      const {
        passwordHash: _passwordHash,
        sessionVersion: _sessionVersion,
        resetTokenHash: _resetTokenHash,
        resetTokenExpiresAt: _resetTokenExpiresAt,
        ...profile
      } = storedUser;
      return {
        ...profile,
        authUserId: profile.authUserId ?? null,
      };
    });
    const needsCategoriesSeed = !Array.isArray(parsed.categories) || parsed.categories.length === 0;
    cachedStore = {
      companies: parsed.companies,
      businessUnits: parsed.businessUnits,
      categories: needsCategoriesSeed ? structuredClone(CATEGORIES) : parsed.categories!,
      reports: parsed.reports,
      users,
      preferences:
        parsed.preferences && typeof parsed.preferences === "object" ? parsed.preferences : {},
      reportViewCounts:
        parsed.reportViewCounts &&
        typeof parsed.reportViewCounts === "object" &&
        !Array.isArray(parsed.reportViewCounts)
          ? parsed.reportViewCounts
          : {},
      reportViewEvents:
        parsed.reportViewEvents &&
        typeof parsed.reportViewEvents === "object" &&
        !Array.isArray(parsed.reportViewEvents)
          ? parsed.reportViewEvents
          : {},
      reportViewEventsMigrated: true,
    };
    if (needsReportViewBackfill) {
      const eventCutoff = Date.now() - REPORT_VIEW_EVENT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
      cachedStore.reportViewEvents = backfillMissingReportViewEvents(
        cachedStore.reportViewCounts,
        cachedStore.reportViewEvents,
        eventCutoff,
      );
    }
    if (removedLegacyCredentials || needsReportViewBackfill || needsCategoriesSeed) {
      saveStore(cachedStore);
    }
    return cachedStore;
  }

  cachedStore = createDefaultStore();
  saveStore(cachedStore);
  return cachedStore;
}

function getEmptyPreferences(): UserPreferences {
  return {
    favouriteIds: [],
    recentIds: [],
    selectedCompanyId: "",
    selectedBusinessUnitId: ALL_BUSINESS_UNITS,
  };
}

function saveStore(store: StoredData): void {
  cachedStore = store;
  if (process.env["VITEST"] || isNeonDbConfigured()) return;
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true, mode: 0o700 });
    }
    const tmpPath = path.resolve(STORE_DIR, `portal-store.${process.pid}.tmp`);
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (error) {
    throw new Error("Unable to persist portal data.", { cause: error });
  }
}

export function resetServerStoreForTests(): void {
  cachedStore = createDefaultStore();
}

export function assertSameOriginRequest(headers: {
  origin?: string | undefined;
  host?: string | undefined;
  forwardedHost?: string | undefined;
}): void {
  if (!headers.origin) return;
  let originHost = "";
  try {
    originHost = new URL(headers.origin).host.toLowerCase();
  } catch {
    throw new PortalAuthError("Invalid request origin.", 403, "INVALID_ORIGIN");
  }

  const expectedRaw = (headers.forwardedHost || headers.host || "")
    .split(",")[0]
    ?.trim()
    .toLowerCase();
  if (expectedRaw && originHost !== expectedRaw) {
    throw new PortalAuthError("Cross-origin request rejected.", 403, "INVALID_ORIGIN");
  }
}

function toAuthProfile(user: StoredUser): AuthUserProfile {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    roles: [user.role],
    isActive: user.isActive,
    companyIds: [...user.companyIds],
    businessUnitIds: [...user.businessUnitIds],
    reportIds: [...user.reportIds],
  };
}

function toPortalUser(user: StoredUser): PortalUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    companyIds: [...user.companyIds],
    businessUnitIds: [...user.businessUnitIds],
    reportIds: [...user.reportIds],
  };
}

function loadScopedCatalogFromData(
  data: { companies: Company[]; businessUnits: BusinessUnit[]; reports: Report[] },
  user: AuthUserProfile,
): { companies: Company[]; businessUnits: BusinessUnit[]; reports: Report[] } {
  if (isSuperAdminRole(user.role)) {
    return {
      companies: [...data.companies],
      businessUnits: [...data.businessUnits],
      reports: data.reports.filter((r) => canAccessReport(r, user)),
    };
  }

  const allowedCompanies = new Set(user.companyIds);
  const companies = data.companies.filter((c) => allowedCompanies.has(c.id));
  const businessUnits = data.businessUnits.filter((b) => {
    if (!allowedCompanies.has(b.companyId)) return false;
    if (user.businessUnitIds.length === 0) return true;
    return user.businessUnitIds.includes(b.id);
  });
  const reports = data.reports.filter((r) => canAccessReport(r, user));

  return { companies, businessUnits, reports };
}

function listScopedUsersFromData(allUsers: StoredUser[], caller: AuthUserProfile): PortalUser[] {
  if (caller.role === "Super Administrator") {
    return allUsers.map(toPortalUser).sort((a, b) => a.name.localeCompare(b.name));
  }
  if (caller.role === "Company Administrator") {
    return allUsers
      .filter(
        (u) =>
          u.role !== "Super Administrator" &&
          u.companyIds.some((cid) => caller.companyIds.includes(cid)),
      )
      .map(toPortalUser)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  return [];
}

function buildUserContextPayloadFromData(
  data: {
    companies: Company[];
    businessUnits: BusinessUnit[];
    categories: Category[];
    reports: Report[];
    users: StoredUser[];
    preferences: UserPreferences | null;
  },
  storedUser: StoredUser,
): PortalContextPayload {
  if (!storedUser.isActive) {
    return {
      status: "denied",
      code: "ACCOUNT_INACTIVE",
      message: "Your account is inactive. Contact an administrator to restore portal access.",
    };
  }
  if (!ROLES.includes(storedUser.role)) {
    return {
      status: "denied",
      code: "NO_ROLE",
      message: "No valid portal role is assigned to your account. Contact an administrator.",
    };
  }

  const user = toAuthProfile(storedUser);
  const catalog = loadScopedCatalogFromData(data, user);
  const users = listScopedUsersFromData(data.users, user);

  return {
    status: "authenticated",
    user,
    companies: catalog.companies,
    businessUnits: catalog.businessUnits,
    categories: data.categories.length ? [...data.categories] : structuredClone(CATEGORIES),
    reports: catalog.reports,
    users,
    preferences: data.preferences ?? getEmptyPreferences(),
  };
}

function buildUserContextPayload(store: StoredData, storedUser: StoredUser): PortalContextPayload {
  return buildUserContextPayloadFromData(
    {
      companies: store.companies,
      businessUnits: store.businessUnits,
      categories: store.categories,
      reports: store.reports,
      users: store.users,
      preferences: store.preferences[storedUser.id] ?? null,
    },
    storedUser,
  );
}

async function verifyNeonIdentity(authHeader: string | undefined): Promise<PortalAuthIdentity> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new PortalAuthError("Authentication required.", 401, "MISSING_TOKEN");
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    throw new PortalAuthError("Authentication required.", 401, "MISSING_TOKEN");
  }

  if (!isNeonAuthConfiguredOnServer()) {
    try {
      return verifyLocalAuthToken(token);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Your session is invalid or has expired.";
      throw new PortalAuthError(msg, 401, "INVALID_TOKEN");
    }
  }

  const baseUrl = (process.env["NEON_AUTH_BASE_URL"] ?? "").trim().replace(/\/+$/, "");
  if (!baseUrl) {
    throw new PortalAuthError("Neon Auth is not configured on the server.", 500, "AUTH_CONFIG");
  }

  let origin: string;
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    throw new PortalAuthError("Neon Auth URL is invalid.", 500, "AUTH_CONFIG");
  }

  if (!neonJwks || neonAuthBaseUrl !== baseUrl) {
    neonJwks = createRemoteJWKSet(new URL(`${baseUrl}/.well-known/jwks.json`));
    neonAuthBaseUrl = baseUrl;
  }

  let payload;
  try {
    ({ payload } = await jwtVerify(token, neonJwks, {
      algorithms: ["EdDSA"],
      issuer: origin,
      audience: origin,
    }));
  } catch {
    throw new PortalAuthError(
      "Your Neon Auth session is invalid or has expired.",
      401,
      "INVALID_TOKEN",
    );
  }

  if (
    typeof payload.sub !== "string" ||
    typeof payload["email"] !== "string" ||
    payload["emailVerified"] !== true
  ) {
    throw new PortalAuthError(
      "Verify your email address before accessing the portal.",
      403,
      "EMAIL_NOT_VERIFIED",
    );
  }

  return { id: payload.sub, email: payload["email"], emailVerified: true };
}

async function authenticateUserOnly(authHeader: string | undefined): Promise<{
  store: StoredData | null;
  storedUser: StoredUser;
  authUser: AuthUserProfile;
}> {
  const identity = await verifyNeonIdentity(authHeader);

  if (isNeonDbConfigured()) {
    const candidates = await neonFindUserCandidatesForIdentity(identity);
    const storedUser = findPortalProfileForIdentity(identity, candidates);
    if (!storedUser) {
      throw new PortalAuthError(
        "No active portal invitation matches this verified email address.",
        403,
        "NO_PROFILE",
      );
    }
    if (!storedUser.authUserId) {
      storedUser.authUserId = identity.id;
      await neonLinkAuthUserId(storedUser.id, identity.id);
    }
    if (!storedUser.isActive) {
      throw new PortalAuthError(
        "Your account is inactive. Contact an administrator to restore portal access.",
        403,
        "ACCOUNT_INACTIVE",
      );
    }
    return { store: null, storedUser, authUser: toAuthProfile(storedUser) };
  }

  const store = loadStore();
  const storedUser = findPortalProfileForIdentity(identity, store.users);
  if (!storedUser) {
    throw new PortalAuthError(
      "No active portal invitation matches this verified email address.",
      403,
      "NO_PROFILE",
    );
  }
  if (!storedUser.authUserId) {
    storedUser.authUserId = identity.id;
    saveStore(store);
  }
  if (!storedUser.isActive) {
    throw new PortalAuthError(
      "Your account is inactive. Contact an administrator to restore portal access.",
      403,
      "ACCOUNT_INACTIVE",
    );
  }
  return { store, storedUser, authUser: toAuthProfile(storedUser) };
}

function assertAdmin(authUser: AuthUserProfile): void {
  if (authUser.role !== "Super Administrator" && authUser.role !== "Company Administrator") {
    throw new PortalAuthError("Administrators only.", 403, "FORBIDDEN");
  }
}

function getPublicNeonAuthUrl(): string {
  return (process.env["VITE_NEON_AUTH_URL"] || process.env["NEON_AUTH_BASE_URL"] || "")
    .trim()
    .replace(/\/+$/, "");
}

export async function getBootstrapStatus(): Promise<{
  needsInitialSetup: boolean;
  neonAuthUrl: string;
}> {
  const neonAuthUrl = getPublicNeonAuthUrl();
  if (isNeonDbConfigured()) {
    const count = await neonCountUsers();
    return { needsInitialSetup: count === 0, neonAuthUrl };
  }
  const store = loadStore();
  return { needsInitialSetup: store.users.length === 0, neonAuthUrl };
}

const initialSetupSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(100),
});

export async function claimInitialSuperAdmin(
  authHeader: string | undefined,
  rawInput: unknown,
): Promise<PortalContextPayload> {
  const identity = await verifyNeonIdentity(authHeader);
  const input = initialSetupSchema.parse(rawInput);

  if (isNeonDbConfigured()) {
    const count = await neonCountUsers();
    if (count > 0) {
      throw new PortalAuthError(
        "Initial portal administrator has already been configured. Please sign in.",
        409,
        "ALREADY_INITIALIZED",
      );
    }
    const [companies, businessUnits] = await Promise.all([
      neonLoadCompanies(),
      neonLoadBusinessUnits(),
    ]);
    const user: StoredUser = {
      id: `u_${crypto.randomUUID()}`,
      authUserId: identity.id,
      name: input.name,
      email: identity.email.trim().toLowerCase(),
      role: "Super Administrator",
      isActive: true,
      companyIds: companies.map((c) => c.id),
      businessUnitIds: businessUnits.map((b) => b.id),
      reportIds: [],
      createdAt: new Date().toISOString(),
    };
    const claimed = await neonClaimInitialSuperAdmin(user);
    if (!claimed) {
      throw new PortalAuthError(
        "Initial portal administrator has already been configured. Please sign in.",
        409,
        "ALREADY_INITIALIZED",
      );
    }
    const bundle = await neonLoadUserContextBundle(user);
    return buildUserContextPayloadFromData(bundle, user);
  }

  const store = loadStore();
  if (store.users.length > 0) {
    throw new PortalAuthError(
      "Initial portal administrator has already been configured. Please sign in.",
      409,
      "ALREADY_INITIALIZED",
    );
  }
  const user: StoredUser = {
    id: `u_${crypto.randomUUID()}`,
    authUserId: identity.id,
    name: input.name,
    email: identity.email.trim().toLowerCase(),
    role: "Super Administrator",
    isActive: true,
    companyIds: store.companies.map((c) => c.id),
    businessUnitIds: store.businessUnits.map((b) => b.id),
    reportIds: [],
    createdAt: new Date().toISOString(),
  };
  store.users.push(user);
  saveStore(store);
  return buildUserContextPayload(store, user);
}

export async function getMyPortalContext(
  authHeader: string | undefined,
): Promise<PortalContextPayload> {
  const { store, storedUser } = await authenticateUserOnly(authHeader);
  if (isNeonDbConfigured()) {
    const bundle = await neonLoadUserContextBundle(storedUser);
    return buildUserContextPayloadFromData(bundle, storedUser);
  }
  return buildUserContextPayload(store!, storedUser);
}

export async function verifyReportAccess(
  authHeader: string | undefined,
  reportId: string,
): Promise<{ authorized: boolean; report?: Report }> {
  const { store, authUser } = await authenticateUserOnly(authHeader);
  const report = isNeonDbConfigured()
    ? await neonFindReportById(reportId)
    : (store!.reports.find((r) => r.id === reportId) ?? null);
  if (!report || !canAccessReport(report, authUser)) {
    return { authorized: false };
  }
  return { authorized: true, report };
}

export async function recordReportView(
  authHeader: string | undefined,
  input: { reportId: string; viewId: string },
): Promise<boolean> {
  const { store, authUser } = await authenticateUserOnly(authHeader);
  const report = isNeonDbConfigured()
    ? await neonFindReportById(input.reportId)
    : (store!.reports.find((item) => item.id === input.reportId) ?? null);
  if (!report || !canAccessReport(report, authUser)) {
    throw new PortalAuthError("Report is not available to this user.", 403, "FORBIDDEN");
  }

  const viewedAt = new Date().toISOString();
  const eventCutoff = Date.now() - REPORT_VIEW_EVENT_RETENTION_DAYS * 24 * 60 * 60 * 1000;

  if (isNeonDbConfigured()) {
    return neonRecordReportView({
      userId: authUser.id,
      reportId: report.id,
      viewId: input.viewId,
      viewedAt,
      retentionCutoffIso: new Date(eventCutoff).toISOString(),
    });
  }

  const localStore = store!;
  const key = JSON.stringify([authUser.id, report.id]);
  const eventKey = JSON.stringify([authUser.id, report.id, input.viewId]);
  if (localStore.reportViewEvents[eventKey]) return false;
  const current = localStore.reportViewCounts[key];
  if (current?.lastViewId === input.viewId) return false;

  localStore.reportViewEvents[eventKey] = {
    userId: authUser.id,
    reportId: report.id,
    viewedAt,
  };
  localStore.reportViewCounts[key] = incrementReportViewCounter(current, {
    userId: authUser.id,
    reportId: report.id,
    viewId: input.viewId,
    viewedAt,
  });
  for (const [storedEventKey, event] of Object.entries(localStore.reportViewEvents)) {
    const eventTime = Date.parse(event.viewedAt);
    if (!Number.isFinite(eventTime) || eventTime < eventCutoff) {
      delete localStore.reportViewEvents[storedEventKey];
    }
  }
  saveStore(localStore);
  return true;
}

export async function getReportViewAudit(
  authHeader: string | undefined,
  range: ReportActivityRange,
): Promise<ReportViewAuditEntry[]> {
  const { store, authUser } = await authenticateUserOnly(authHeader);
  assertAdmin(authUser);

  if (isNeonDbConfigured()) {
    return neonLoadReportViewAudit({
      range,
      isSuperAdmin: authUser.role === "Super Administrator",
      companyIds: authUser.companyIds,
    });
  }

  const localStore = store!;
  const visibleUsers = new Set(
    listScopedUsersFromData(localStore.users, authUser).map((u) => u.id),
  );
  const visibleReports = new Map(
    localStore.reports
      .filter(
        (report) =>
          authUser.role === "Super Administrator" || authUser.companyIds.includes(report.companyId),
      )
      .map((report) => [report.id, report]),
  );
  const usersById = new Map(localStore.users.map((user) => [user.id, user]));
  const counters: (ReportViewCounter | ReportViewSummary)[] =
    range === "all"
      ? Object.values(localStore.reportViewCounts)
      : summarizeReportViewEvents(Object.values(localStore.reportViewEvents), range);

  return counters
    .flatMap((counter): ReportViewAuditEntry[] => {
      const user = usersById.get(counter.userId);
      const report = visibleReports.get(counter.reportId);
      if (!user || !report || !visibleUsers.has(user.id)) return [];
      return [
        {
          userId: user.id,
          userName: user.name,
          userEmail: user.email,
          reportId: report.id,
          reportName: report.name,
          viewCount: counter.viewCount,
          lastViewedAt: counter.lastViewedAt,
        },
      ];
    })
    .sort((a, b) => b.lastViewedAt.localeCompare(a.lastViewedAt));
}

const createUserSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(255),
  role: z.enum(ROLES),
  companyIds: z.array(z.string().trim().min(1)).default([]),
  businessUnitIds: z.array(z.string().trim().min(1)).default([]),
  reportIds: z.array(z.string().trim().min(1)).default([]),
});

export async function adminCreateUser(
  authHeader: string | undefined,
  rawInput: unknown,
): Promise<{ user: PortalUser; invited: boolean; accountPath: string }> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);

  const input = createUserSchema.parse(rawInput);
  const email = input.email.toLowerCase();

  if (caller.role === "Company Administrator") {
    if (input.role === "Super Administrator") {
      throw new PortalAuthError(
        "Company Administrators cannot create or assign Super Administrator accounts.",
        403,
        "FORBIDDEN",
      );
    }
    if (
      input.companyIds.length === 0 ||
      input.companyIds.some((cid) => !caller.companyIds.includes(cid))
    ) {
      throw new PortalAuthError(
        "You can only create users within your assigned companies.",
        403,
        "FORBIDDEN",
      );
    }
  }

  const duplicate = isNeonDbConfigured()
    ? await neonUserExistsByEmail(email)
    : store!.users.some((u) => u.email.toLowerCase() === email);
  if (duplicate) {
    throw new PortalAuthError("A user with this email already exists.", 409, "DUPLICATE_EMAIL");
  }

  const created: StoredUser = {
    id: `u_${crypto.randomUUID()}`,
    authUserId: null,
    name: input.name,
    email,
    role: input.role,
    isActive: true,
    companyIds: [...input.companyIds],
    businessUnitIds: [...input.businessUnitIds],
    reportIds: [...input.reportIds],
    createdAt: new Date().toISOString(),
  };

  if (isNeonDbConfigured()) {
    await neonInsertUser(created);
  } else {
    store!.users.push(created);
    saveStore(store!);
  }

  return {
    user: toPortalUser(created),
    invited: true,
    accountPath: `/login?activate=${encodeURIComponent(created.email)}`,
  };
}

export async function adminGenerateAccountLink(
  authHeader: string | undefined,
  targetUserId: string,
): Promise<{ accountPath: string }> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);

  const target = isNeonDbConfigured()
    ? await neonFindUserById(targetUserId)
    : (store!.users.find((u) => u.id === targetUserId) ?? null);
  if (!target) {
    throw new PortalAuthError("User not found.", 404, "USER_NOT_FOUND");
  }
  if (!target.isActive) {
    throw new PortalAuthError(
      "Cannot issue an account link for an inactive user.",
      400,
      "ACCOUNT_INACTIVE",
    );
  }
  if (caller.role === "Company Administrator") {
    if (target.role === "Super Administrator") {
      throw new PortalAuthError(
        "Company Administrators cannot manage Super Administrator accounts.",
        403,
        "FORBIDDEN",
      );
    }
    if (!target.companyIds.some((cid) => caller.companyIds.includes(cid))) {
      throw new PortalAuthError(
        "You can only manage users within your assigned companies.",
        403,
        "FORBIDDEN",
      );
    }
  }

  return {
    accountPath: target.authUserId
      ? `/forgot-password?email=${encodeURIComponent(target.email)}`
      : `/login?activate=${encodeURIComponent(target.email)}`,
  };
}

const updateUserSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1).max(100),
  role: z.enum(ROLES),
  isActive: z.boolean(),
  companyIds: z.array(z.string().trim().min(1)).default([]),
  businessUnitIds: z.array(z.string().trim().min(1)).default([]),
  reportIds: z.array(z.string().trim().min(1)).default([]),
});

export async function adminUpdateUser(
  authHeader: string | undefined,
  rawInput: unknown,
): Promise<PortalUser> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);

  const input = updateUserSchema.parse(rawInput);
  const target = isNeonDbConfigured()
    ? await neonFindUserById(input.id)
    : (store!.users.find((u) => u.id === input.id) ?? null);
  if (!target) {
    throw new PortalAuthError("User not found.", 404, "USER_NOT_FOUND");
  }

  if (caller.role === "Company Administrator") {
    if (target.role === "Super Administrator" || input.role === "Super Administrator") {
      throw new PortalAuthError(
        "Company Administrators cannot modify or promote Super Administrator accounts.",
        403,
        "FORBIDDEN",
      );
    }
    const targetInCallerCompany = target.companyIds.some((cid) => caller.companyIds.includes(cid));
    const updatedInCallerCompany =
      input.companyIds.length > 0 &&
      input.companyIds.every((cid) => caller.companyIds.includes(cid));
    if (!targetInCallerCompany || !updatedInCallerCompany) {
      throw new PortalAuthError(
        "You can only manage users within your assigned companies.",
        403,
        "FORBIDDEN",
      );
    }
  }

  if (target.id === caller.id && !input.isActive) {
    throw new PortalAuthError("You cannot deactivate your own account.", 400, "SELF_DEACTIVATE");
  }

  target.name = input.name;
  target.role = input.role;
  target.isActive = input.isActive;
  target.companyIds = [...input.companyIds];
  target.businessUnitIds = [...input.businessUnitIds];
  target.reportIds = [...input.reportIds];
  if (isNeonDbConfigured()) {
    await neonUpdateUser(target);
  } else {
    saveStore(store!);
  }
  return toPortalUser(target);
}

export async function adminDeleteUser(
  authHeader: string | undefined,
  targetUserId: string,
): Promise<void> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);

  if (targetUserId === caller.id) {
    throw new PortalAuthError("You cannot remove your own account.", 400, "SELF_REMOVE");
  }

  const target = isNeonDbConfigured()
    ? await neonFindUserById(targetUserId)
    : (store!.users.find((u) => u.id === targetUserId) ?? null);
  if (!target) {
    throw new PortalAuthError("User not found.", 404, "USER_NOT_FOUND");
  }

  if (caller.role === "Company Administrator") {
    if (target.role === "Super Administrator") {
      throw new PortalAuthError(
        "Company Administrators cannot remove Super Administrator accounts.",
        403,
        "FORBIDDEN",
      );
    }
    if (!target.companyIds.some((cid) => caller.companyIds.includes(cid))) {
      throw new PortalAuthError(
        "You can only manage users within your assigned companies.",
        403,
        "FORBIDDEN",
      );
    }
  }

  target.isActive = false;
  if (isNeonDbConfigured()) {
    await neonDeactivateUser(target.id);
  } else {
    saveStore(store!);
  }
}

const ALLOWED_REPORT_ICONS = new Set<string>(REPORT_ICON_IDS);

const reportInputSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(300),
  categoryId: z.string().trim().min(1),
  companyId: z.string().trim().min(1),
  businessUnitIds: z.array(z.string().trim().min(1)),
  icon: z.string().trim().max(40).default(""),
  workspaceId: z.string().trim().max(64),
  powerBiReportId: z.string().trim().max(64),
  publicEmbedUrl: z.string().trim().max(2000),
  active: z.boolean(),
  visibleRoles: z.array(z.enum(ROLES)),
  addedAt: z.string().trim().min(1),
});

export async function adminSaveReport(
  authHeader: string | undefined,
  rawReport: unknown,
): Promise<Report> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);

  const parsed = reportInputSchema.parse(rawReport);
  if (caller.role === "Company Administrator" && !caller.companyIds.includes(parsed.companyId)) {
    throw new PortalAuthError(
      "You can only manage reports within your assigned companies.",
      403,
      "FORBIDDEN",
    );
  }

  if (parsed.icon && !ALLOWED_REPORT_ICONS.has(parsed.icon)) {
    throw new PortalAuthError("Invalid report icon.", 400, "INVALID_ICON");
  }

  const sanitizedPublicUrl = parsed.publicEmbedUrl
    ? parsePublicEmbedUrl(parsed.publicEmbedUrl)
    : "";
  if (parsed.publicEmbedUrl && !sanitizedPublicUrl) {
    throw new PortalAuthError("Invalid Power BI public embed URL.", 400, "INVALID_EMBED_URL");
  }

  if (parsed.workspaceId && !isGuid(parsed.workspaceId)) {
    throw new PortalAuthError("Power BI Workspace ID must be a valid GUID.", 400, "INVALID_GUID");
  }
  if (parsed.powerBiReportId && !isGuid(parsed.powerBiReportId)) {
    throw new PortalAuthError("Power BI Report ID must be a valid GUID.", 400, "INVALID_GUID");
  }

  const nextReport: Report = {
    ...parsed,
    icon: parsed.icon,
    publicEmbedUrl: sanitizedPublicUrl,
  };

  if (isNeonDbConfigured()) {
    await neonUpsertReport(nextReport);
  } else {
    const localStore = store!;
    const exists = localStore.reports.some((r) => r.id === nextReport.id);
    localStore.reports = exists
      ? localStore.reports.map((r) => (r.id === nextReport.id ? nextReport : r))
      : [...localStore.reports, nextReport];
    saveStore(localStore);
  }
  return nextReport;
}

export async function adminDeleteReport(
  authHeader: string | undefined,
  reportId: string,
): Promise<void> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);

  const existing = isNeonDbConfigured()
    ? await neonFindReportById(reportId)
    : (store!.reports.find((r) => r.id === reportId) ?? null);
  if (
    existing &&
    caller.role === "Company Administrator" &&
    !caller.companyIds.includes(existing.companyId)
  ) {
    throw new PortalAuthError(
      "You can only delete reports within your assigned companies.",
      403,
      "FORBIDDEN",
    );
  }

  if (isNeonDbConfigured()) {
    await neonDeleteReport(reportId);
  } else {
    const localStore = store!;
    localStore.reports = localStore.reports.filter((r) => r.id !== reportId);
    for (const user of localStore.users) {
      user.reportIds = user.reportIds.filter((id) => id !== reportId);
    }
    for (const prefs of Object.values(localStore.preferences)) {
      prefs.favouriteIds = prefs.favouriteIds.filter((id) => id !== reportId);
      prefs.recentIds = prefs.recentIds.filter((id) => id !== reportId);
    }
    saveStore(localStore);
  }
}

export async function adminAddCompany(
  authHeader: string | undefined,
  rawCompany: unknown,
): Promise<Company> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);
  if (caller.role !== "Super Administrator") {
    throw new PortalAuthError(
      "Only Super Administrators can create new companies.",
      403,
      "FORBIDDEN",
    );
  }
  const company = z
    .object({ id: z.string().trim().min(1), name: z.string().trim().min(1).max(120) })
    .parse(rawCompany);

  if (isNeonDbConfigured()) {
    if (!(await neonCompanyExists(company.id))) {
      await neonAddCompany(company);
    }
  } else if (!store!.companies.some((c) => c.id === company.id)) {
    store!.companies.push(company);
    saveStore(store!);
  }
  return company;
}

export async function adminAddBusinessUnit(
  authHeader: string | undefined,
  rawUnit: unknown,
): Promise<BusinessUnit> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);
  const unit = z
    .object({
      id: z.string().trim().min(1),
      companyId: z.string().trim().min(1),
      name: z.string().trim().min(1).max(60),
    })
    .parse(rawUnit);

  if (caller.role === "Company Administrator" && !caller.companyIds.includes(unit.companyId)) {
    throw new PortalAuthError(
      "You can only add business units to your assigned companies.",
      403,
      "FORBIDDEN",
    );
  }

  if (isNeonDbConfigured()) {
    if (!(await neonBusinessUnitExists(unit.id))) {
      await neonAddBusinessUnit(unit);
    }
  } else if (!store!.businessUnits.some((b) => b.id === unit.id)) {
    store!.businessUnits.push(unit);
    saveStore(store!);
  }
  return unit;
}

const categorySchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9-]+$/i, "Category ID may only contain letters, numbers, and hyphens."),
  name: z.string().trim().min(1, "Category name is required.").max(60),
});

export async function adminSaveCategory(
  authHeader: string | undefined,
  rawCategory: unknown,
): Promise<Category> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);
  const category = categorySchema.parse(rawCategory);
  const normalizedName = category.name.toLowerCase();

  if (isNeonDbConfigured()) {
    const existing = await neonLoadCategories();
    if (existing.some((c) => c.id !== category.id && c.name.toLowerCase() === normalizedName)) {
      throw new PortalAuthError(
        "A category with this name already exists.",
        409,
        "DUPLICATE_CATEGORY",
      );
    }
    await neonSaveCategory(category);
  } else {
    const localStore = store!;
    if (
      localStore.categories.some(
        (c) => c.id !== category.id && c.name.toLowerCase() === normalizedName,
      )
    ) {
      throw new PortalAuthError(
        "A category with this name already exists.",
        409,
        "DUPLICATE_CATEGORY",
      );
    }
    const exists = localStore.categories.some((c) => c.id === category.id);
    localStore.categories = exists
      ? localStore.categories.map((c) => (c.id === category.id ? category : c))
      : [...localStore.categories, category];
    saveStore(localStore);
  }

  return category;
}

export async function adminDeleteCategory(
  authHeader: string | undefined,
  categoryId: string,
): Promise<void> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);
  const id = categoryId.trim();
  if (!id) {
    throw new PortalAuthError("Category ID is required.", 400, "VALIDATION_ERROR");
  }

  if (isNeonDbConfigured()) {
    const reportCount = await neonCountReportsInCategory(id);
    if (reportCount > 0) {
      throw new PortalAuthError(
        `Move or delete the ${reportCount} report${reportCount === 1 ? "" : "s"} in this category before deleting it.`,
        400,
        "CATEGORY_IN_USE",
      );
    }
    await neonDeleteCategory(id);
  } else {
    const localStore = store!;
    const reportCount = localStore.reports.filter((r) => r.categoryId === id).length;
    if (reportCount > 0) {
      throw new PortalAuthError(
        `Move or delete the ${reportCount} report${reportCount === 1 ? "" : "s"} in this category before deleting it.`,
        400,
        "CATEGORY_IN_USE",
      );
    }
    localStore.categories = localStore.categories.filter((c) => c.id !== id);
    saveStore(localStore);
  }
}

export async function adminUpdateCompany(
  authHeader: string | undefined,
  rawCompany: unknown,
): Promise<Company> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);
  if (caller.role !== "Super Administrator") {
    throw new PortalAuthError("Only Super Administrators can rename companies.", 403, "FORBIDDEN");
  }
  const company = z
    .object({ id: z.string().trim().min(1), name: z.string().trim().min(1).max(120) })
    .parse(rawCompany);
  const normalizedName = company.name.toLowerCase();

  if (isNeonDbConfigured()) {
    const companies = await neonLoadCompanies();
    if (!companies.some((c) => c.id === company.id)) {
      throw new PortalAuthError("Company not found.", 404, "COMPANY_NOT_FOUND");
    }
    if (companies.some((c) => c.id !== company.id && c.name.toLowerCase() === normalizedName)) {
      throw new PortalAuthError("A company with this name already exists.", 409, "DUPLICATE_NAME");
    }
    await neonUpdateCompany(company);
  } else {
    const localStore = store!;
    if (!localStore.companies.some((c) => c.id === company.id)) {
      throw new PortalAuthError("Company not found.", 404, "COMPANY_NOT_FOUND");
    }
    if (
      localStore.companies.some(
        (c) => c.id !== company.id && c.name.toLowerCase() === normalizedName,
      )
    ) {
      throw new PortalAuthError("A company with this name already exists.", 409, "DUPLICATE_NAME");
    }
    localStore.companies = localStore.companies.map((c) => (c.id === company.id ? company : c));
    saveStore(localStore);
  }
  return company;
}

export async function adminDeleteCompany(
  authHeader: string | undefined,
  companyId: string,
): Promise<void> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);
  if (caller.role !== "Super Administrator") {
    throw new PortalAuthError("Only Super Administrators can delete companies.", 403, "FORBIDDEN");
  }
  const id = companyId.trim();
  if (!id) {
    throw new PortalAuthError("Company ID is required.", 400, "VALIDATION_ERROR");
  }

  if (isNeonDbConfigured()) {
    const [unitCount, reportCount] = await Promise.all([
      neonCountBusinessUnitsInCompany(id),
      neonCountReportsInCompany(id),
    ]);
    if (unitCount > 0 || reportCount > 0) {
      throw new PortalAuthError(
        `Remove or reassign ${unitCount} unit${unitCount === 1 ? "" : "s"} and ${reportCount} report${reportCount === 1 ? "" : "s"} before deleting this company.`,
        400,
        "COMPANY_IN_USE",
      );
    }
    await neonDeleteCompany(id);
  } else {
    const localStore = store!;
    const unitCount = localStore.businessUnits.filter((b) => b.companyId === id).length;
    const reportCount = localStore.reports.filter((r) => r.companyId === id).length;
    if (unitCount > 0 || reportCount > 0) {
      throw new PortalAuthError(
        `Remove or reassign ${unitCount} unit${unitCount === 1 ? "" : "s"} and ${reportCount} report${reportCount === 1 ? "" : "s"} before deleting this company.`,
        400,
        "COMPANY_IN_USE",
      );
    }
    localStore.companies = localStore.companies.filter((c) => c.id !== id);
    for (const user of localStore.users) {
      user.companyIds = user.companyIds.filter((cid) => cid !== id);
    }
    saveStore(localStore);
  }
}

export async function adminUpdateBusinessUnit(
  authHeader: string | undefined,
  rawUnit: unknown,
): Promise<BusinessUnit> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);
  const input = z
    .object({ id: z.string().trim().min(1), name: z.string().trim().min(1).max(60) })
    .parse(rawUnit);
  const normalizedName = input.name.toLowerCase();

  if (isNeonDbConfigured()) {
    const existing = await neonFindBusinessUnitById(input.id);
    if (!existing) {
      throw new PortalAuthError("Business unit not found.", 404, "UNIT_NOT_FOUND");
    }
    if (
      caller.role === "Company Administrator" &&
      !caller.companyIds.includes(existing.companyId)
    ) {
      throw new PortalAuthError(
        "You can only rename business units in your assigned companies.",
        403,
        "FORBIDDEN",
      );
    }
    const allUnits = await neonLoadBusinessUnits();
    if (
      allUnits.some(
        (b) =>
          b.id !== existing.id &&
          b.companyId === existing.companyId &&
          b.name.toLowerCase() === normalizedName,
      )
    ) {
      throw new PortalAuthError(
        "This company already has a business unit with this name.",
        409,
        "DUPLICATE_NAME",
      );
    }
    const updated: BusinessUnit = { ...existing, name: input.name };
    await neonUpdateBusinessUnit(updated);
    return updated;
  }

  const localStore = store!;
  const existing = localStore.businessUnits.find((b) => b.id === input.id);
  if (!existing) {
    throw new PortalAuthError("Business unit not found.", 404, "UNIT_NOT_FOUND");
  }
  if (caller.role === "Company Administrator" && !caller.companyIds.includes(existing.companyId)) {
    throw new PortalAuthError(
      "You can only rename business units in your assigned companies.",
      403,
      "FORBIDDEN",
    );
  }
  if (
    localStore.businessUnits.some(
      (b) =>
        b.id !== existing.id &&
        b.companyId === existing.companyId &&
        b.name.toLowerCase() === normalizedName,
    )
  ) {
    throw new PortalAuthError(
      "This company already has a business unit with this name.",
      409,
      "DUPLICATE_NAME",
    );
  }
  const updated: BusinessUnit = { ...existing, name: input.name };
  localStore.businessUnits = localStore.businessUnits.map((b) =>
    b.id === updated.id ? updated : b,
  );
  saveStore(localStore);
  return updated;
}

export async function adminDeleteBusinessUnit(
  authHeader: string | undefined,
  unitId: string,
): Promise<void> {
  const { store, authUser: caller } = await authenticateUserOnly(authHeader);
  assertAdmin(caller);
  const id = unitId.trim();
  if (!id) {
    throw new PortalAuthError("Business unit ID is required.", 400, "VALIDATION_ERROR");
  }

  if (isNeonDbConfigured()) {
    const existing = await neonFindBusinessUnitById(id);
    if (!existing) return;
    if (
      caller.role === "Company Administrator" &&
      !caller.companyIds.includes(existing.companyId)
    ) {
      throw new PortalAuthError(
        "You can only delete business units in your assigned companies.",
        403,
        "FORBIDDEN",
      );
    }
    const reportCount = await neonCountReportsInBusinessUnit(id);
    if (reportCount > 0) {
      throw new PortalAuthError(
        `Remove this business unit from ${reportCount} report${reportCount === 1 ? "" : "s"} before deleting it.`,
        400,
        "UNIT_IN_USE",
      );
    }
    await neonDeleteBusinessUnit(id);
    return;
  }

  const localStore = store!;
  const existing = localStore.businessUnits.find((b) => b.id === id);
  if (!existing) return;
  if (caller.role === "Company Administrator" && !caller.companyIds.includes(existing.companyId)) {
    throw new PortalAuthError(
      "You can only delete business units in your assigned companies.",
      403,
      "FORBIDDEN",
    );
  }
  const reportCount = localStore.reports.filter((r) => r.businessUnitIds.includes(id)).length;
  if (reportCount > 0) {
    throw new PortalAuthError(
      `Remove this business unit from ${reportCount} report${reportCount === 1 ? "" : "s"} before deleting it.`,
      400,
      "UNIT_IN_USE",
    );
  }
  localStore.businessUnits = localStore.businessUnits.filter((b) => b.id !== id);
  for (const user of localStore.users) {
    user.businessUnitIds = user.businessUnitIds.filter((uid) => uid !== id);
  }
  saveStore(localStore);
}

const prefsSchema = z.object({
  favouriteIds: z.array(z.string().trim().min(1)).max(200),
  recentIds: z.array(z.string().trim().min(1)).max(24),
  selectedCompanyId: z.string().trim().max(120),
  selectedBusinessUnitId: z.string().trim().max(120),
  defaultReportId: z.string().trim().max(120).optional(),
});

export async function saveOwnPreferences(
  authHeader: string | undefined,
  rawPrefs: unknown,
): Promise<UserPreferences> {
  const { store, authUser } = await authenticateUserOnly(authHeader);
  const parsed = prefsSchema.parse(rawPrefs);
  const prefs: UserPreferences = {
    favouriteIds: parsed.favouriteIds,
    recentIds: parsed.recentIds,
    selectedCompanyId: parsed.selectedCompanyId,
    selectedBusinessUnitId: parsed.selectedBusinessUnitId,
    ...(parsed.defaultReportId ? { defaultReportId: parsed.defaultReportId } : {}),
  };
  if (isNeonDbConfigured()) {
    await neonSavePreferences(authUser.id, prefs);
  } else {
    store!.preferences[authUser.id] = prefs;
    saveStore(store!);
  }
  return prefs;
}
