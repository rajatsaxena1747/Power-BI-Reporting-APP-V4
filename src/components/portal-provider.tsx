import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  ADMIN_ROLES,
  ALL_BUSINESS_UNITS,
  CATEGORIES,
  accessibleForUser,
  inScope,
  isSuperAdminRole,
  toggleIn,
  type AuthUserProfile,
  type BusinessUnit,
  type Category,
  type Company,
  type PortalContextPayload,
  type PortalUser,
  type PowerBiEmbedConfig,
  type ReportActivityRange,
  type Report,
  type ReportViewAuditEntry,
  type Role,
  type UserPreferences,
} from "@/lib/portal-data";
import {
  adminAddBusinessUnitFn,
  adminAddCompanyFn,
  adminCreateUserFn,
  adminDeleteBusinessUnitFn,
  adminDeleteCategoryFn,
  adminDeleteCompanyFn,
  adminDeleteReportFn,
  adminDeleteUserFn,
  adminGenerateAccountLinkFn,
  adminSaveCategoryFn,
  adminSaveReportFn,
  adminUpdateBusinessUnitFn,
  adminUpdateCompanyFn,
  adminUpdateUserFn,
  claimInitialSuperAdminFn,
  getBootstrapStatusFn,
  getMyPortalContextFn,
  getPowerBiEmbedConfigFn,
  getReportViewAuditFn,
  recordReportViewFn,
  saveOwnPreferencesFn,
  verifyReportAccessFn,
} from "@/lib/portal.functions";
import { configureNeonAuthUrl, getNeonAuthClient } from "@/lib/neon-auth";

export type AuthStatus = "loading" | "unauthenticated" | "authenticated" | "denied";

export interface CreatePortalUserInput {
  name: string;
  email: string;
  role: Role;
  companyIds: string[];
  businessUnitIds: string[];
  reportIds: string[];
}

export interface UpdatePortalUserInput {
  id: string;
  name: string;
  role: Role;
  isActive: boolean;
  companyIds: string[];
  businessUnitIds: string[];
  reportIds: string[];
}

interface PortalContextValue {
  authStatus: AuthStatus;
  needsInitialSetup: boolean;
  deniedMessage: string | null;
  currentUser: AuthUserProfile | null;
  companies: Company[];
  businessUnits: BusinessUnit[];
  categories: Category[];
  reports: Report[];
  users: PortalUser[];
  currentUserName: string;
  currentUserEmail: string;
  currentRole: Role | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  selectedCompanyId: string;
  selectedBusinessUnitId: string;
  favouriteIds: string[];
  recentIds: string[];
  defaultReportId: string;
  /** Active reports the authenticated user is authorized to open, across permitted companies. */
  accessibleReports: Report[];
  /** Authorized reports for the selected company and business unit. */
  scopedReports: Report[];
  companyName: (id: string) => string;
  businessUnitName: (id: string) => string;
  categoryName: (id: string) => string;
  claimInitialSuperAdmin: (
    name: string,
  ) => Promise<{ ok: true; user: AuthUserProfile } | { ok: false; error: string }>;
  signIn: (
    email: string,
    password: string,
  ) => Promise<{ ok: true; user: AuthUserProfile } | { ok: false; error: string }>;
  signOut: () => Promise<void>;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  refreshPortalContext: () => Promise<void>;
  verifyReportAccess: (
    reportId: string,
  ) => Promise<{ authorized: boolean; report?: Report; error?: string }>;
  getPowerBiEmbedConfig: (
    reportId: string,
  ) => Promise<{ ok: true; data: PowerBiEmbedConfig } | { ok: false; error: string; code: string }>;
  recordReportView: (reportId: string, viewId: string) => Promise<void>;
  getReportViewAudit: (range: ReportActivityRange) => Promise<ReportViewAuditEntry[]>;
  selectCompany: (id: string) => void;
  selectBusinessUnit: (id: string) => void;
  toggleFavourite: (reportId: string) => void;
  markViewed: (reportId: string) => void;
  clearRecent: () => void;
  setDefaultReportId: (reportId: string) => void;
  saveReport: (report: Report) => Promise<void>;
  deleteReport: (reportId: string) => Promise<void>;
  addCompany: (company: Company) => Promise<void>;
  updateCompany: (company: Company) => Promise<void>;
  deleteCompany: (companyId: string) => Promise<void>;
  addBusinessUnit: (unit: BusinessUnit) => Promise<void>;
  updateBusinessUnit: (input: { id: string; name: string }) => Promise<void>;
  deleteBusinessUnit: (unitId: string) => Promise<void>;
  saveCategory: (category: Category) => Promise<void>;
  deleteCategory: (categoryId: string) => Promise<void>;
  createUser: (input: CreatePortalUserInput) => Promise<{ invited: boolean; accountPath: string }>;
  generateAccountLink: (userId: string) => Promise<{ accountPath: string }>;
  updateUser: (input: UpdatePortalUserInput) => Promise<void>;
  deleteUser: (userId: string) => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

const TOKEN_REFRESH_BUFFER_MS = 60_000;
const PREFS_SAVE_DEBOUNCE_MS = 300;

function readJwtExpMs(token: string): number | null {
  const parts = token.split(".");
  const payloadPart = parts[1];
  if (!payloadPart) return null;
  try {
    const normalized = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
    const parsed = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof parsed.exp === "number" && Number.isFinite(parsed.exp) ? parsed.exp * 1000 : null;
  } catch {
    return null;
  }
}

async function getNeonSessionToken(): Promise<string> {
  const { data, error } = await getNeonAuthClient().token();
  if (error) throw new Error(error.message ?? "Could not retrieve your Neon Auth token.");
  if (!data?.token) {
    throw new Error("Your verified Neon Auth session has expired. Please sign in again.");
  }
  return data.token;
}

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [...list, item];
}

export function PortalProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const [authStatus, setAuthStatus] = useState<AuthStatus>("loading");
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [deniedMessage, setDeniedMessage] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [businessUnits, setBusinessUnits] = useState<BusinessUnit[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [users, setUsers] = useState<PortalUser[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>(ALL_BUSINESS_UNITS);
  const [favouriteIds, setFavouriteIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [defaultReportId, setDefaultReportIdState] = useState<string>("");

  // Access token is kept strictly in React memory (never persisted in localStorage/sessionStorage).
  const accessTokenRef = useRef<string | null>(null);
  const accessTokenExpMsRef = useRef<number | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);
  const prefsReadyRef = useRef(false);
  const prefsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setCachedToken = useCallback((token: string | null) => {
    accessTokenRef.current = token;
    accessTokenExpMsRef.current = token ? readJwtExpMs(token) : null;
  }, []);

  const clearPendingPrefsSave = useCallback(() => {
    if (prefsTimerRef.current !== null) {
      clearTimeout(prefsTimerRef.current);
      prefsTimerRef.current = null;
    }
  }, []);

  const resetPortalState = useCallback(
    (nextStatus: AuthStatus, message: string | null = null) => {
      clearPendingPrefsSave();
      setCachedToken(null);
      loadedUserIdRef.current = null;
      prefsReadyRef.current = false;
      queryClient.clear();
      setCurrentUser(null);
      setCompanies([]);
      setBusinessUnits([]);
      setCategories([]);
      setReports([]);
      setUsers([]);
      setSelectedCompanyId("");
      setSelectedBusinessUnitId(ALL_BUSINESS_UNITS);
      setFavouriteIds([]);
      setRecentIds([]);
      setDefaultReportIdState("");
      setDeniedMessage(message);
      setAuthStatus(nextStatus);
    },
    [clearPendingPrefsSave, queryClient, setCachedToken],
  );

  const applyAuthenticatedContext = useCallback(
    (payload: PortalContextPayload): AuthUserProfile | null => {
      if (payload.status === "denied" || !payload.user) {
        const message =
          payload.message ?? "Your account does not have permission to access this portal.";
        resetPortalState("denied", message);
        return null;
      }

      const user = payload.user;
      const nextCompanies = payload.companies ?? [];
      const nextUnits = payload.businessUnits ?? [];
      const nextCategories = payload.categories?.length ? payload.categories : CATEGORIES;
      const nextReports = payload.reports ?? [];
      const nextUsers = payload.users ?? [];
      const prefs = payload.preferences;

      const userChanged = loadedUserIdRef.current !== null && loadedUserIdRef.current !== user.id;
      if (userChanged) {
        queryClient.clear();
      }
      loadedUserIdRef.current = user.id;

      const validCompanyIds = new Set(nextCompanies.map((c) => c.id));
      const nextCompanyId =
        prefs?.selectedCompanyId && validCompanyIds.has(prefs.selectedCompanyId)
          ? prefs.selectedCompanyId
          : (nextCompanies[0]?.id ?? "");

      const unitsForCompany = nextUnits.filter((b) => b.companyId === nextCompanyId);
      const validUnitIds = new Set(unitsForCompany.map((b) => b.id));
      let nextUnitId = ALL_BUSINESS_UNITS;
      if (prefs?.selectedBusinessUnitId === ALL_BUSINESS_UNITS) {
        nextUnitId =
          unitsForCompany.length === 1 &&
          !isSuperAdminRole(user.role) &&
          user.businessUnitIds.length === 1
            ? unitsForCompany[0]!.id
            : ALL_BUSINESS_UNITS;
      } else if (prefs?.selectedBusinessUnitId && validUnitIds.has(prefs.selectedBusinessUnitId)) {
        nextUnitId = prefs.selectedBusinessUnitId;
      } else if (unitsForCompany.length === 1 && user.businessUnitIds.length === 1) {
        nextUnitId = unitsForCompany[0]!.id;
      }

      const validReportIds = new Set(nextReports.map((r) => r.id));
      const nextFavourites = (prefs?.favouriteIds ?? []).filter((id) => validReportIds.has(id));
      const nextRecent = (prefs?.recentIds ?? []).filter((id) => validReportIds.has(id));
      const nextDefaultReportId =
        prefs?.defaultReportId && validReportIds.has(prefs.defaultReportId)
          ? prefs.defaultReportId
          : "";

      clearPendingPrefsSave();
      prefsReadyRef.current = false;
      setNeedsInitialSetup(false);
      setCurrentUser(user);
      setCompanies(nextCompanies);
      setBusinessUnits(nextUnits);
      setCategories(nextCategories);
      setReports(nextReports);
      setUsers(nextUsers);
      setSelectedCompanyId(nextCompanyId);
      setSelectedBusinessUnitId(nextUnitId);
      setFavouriteIds(nextFavourites);
      setRecentIds(nextRecent);
      setDefaultReportIdState(nextDefaultReportId);
      setDeniedMessage(null);
      setAuthStatus("authenticated");
      queueMicrotask(() => {
        prefsReadyRef.current = true;
      });
      return user;
    },
    [clearPendingPrefsSave, queryClient, resetPortalState],
  );

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const buildTimeAuthUrl = (import.meta.env.VITE_NEON_AUTH_URL ?? "")
          .trim()
          .replace(/\/+$/, "");

        let bootstrap: Awaited<ReturnType<typeof getBootstrapStatusFn>>;
        let session: Awaited<ReturnType<ReturnType<typeof getNeonAuthClient>["getSession"]>>;

        if (buildTimeAuthUrl) {
          // Run bootstrap status and session check concurrently when auth URL is known at build time.
          [bootstrap, session] = await Promise.all([
            getBootstrapStatusFn(),
            getNeonAuthClient().getSession(),
          ]);
        } else {
          bootstrap = await getBootstrapStatusFn();
          if (!bootstrap.ok) throw new Error(bootstrap.error);
          if (!mounted) return;
          configureNeonAuthUrl(bootstrap.data.neonAuthUrl);
          session = await getNeonAuthClient().getSession();
        }

        if (!bootstrap.ok) throw new Error(bootstrap.error);
        if (!mounted) return;

        const runtimeAuthUrl = bootstrap.data.neonAuthUrl.trim().replace(/\/+$/, "");
        if (buildTimeAuthUrl && runtimeAuthUrl !== buildTimeAuthUrl) {
          configureNeonAuthUrl(runtimeAuthUrl);
          session = await getNeonAuthClient().getSession();
        } else {
          configureNeonAuthUrl(runtimeAuthUrl);
        }

        setNeedsInitialSetup(bootstrap.data.needsInitialSetup);

        if (session.error) throw new Error(session.error.message);
        if (!mounted) return;
        if (!session.data?.session || !session.data.user?.emailVerified) {
          resetPortalState("unauthenticated", null);
          return;
        }
        if (bootstrap.data.needsInitialSetup) {
          resetPortalState("unauthenticated", null);
          return;
        }
        const token = await getNeonSessionToken();
        if (!mounted) return;
        setCachedToken(token);
        const context = await getMyPortalContextFn({
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!mounted) return;
        if (!context.ok) {
          resetPortalState(
            context.statusCode === 401 ? "unauthenticated" : "denied",
            context.error,
          );
          return;
        }
        applyAuthenticatedContext(context.data);
      } catch (err) {
        if (mounted) {
          resetPortalState(
            "denied",
            err instanceof Error ? err.message : "Unable to restore your Neon Auth session.",
          );
        }
      }
    };
    void init();
    return () => {
      mounted = false;
    };
  }, [applyAuthenticatedContext, resetPortalState, setCachedToken]);

  const ensureAccessToken = useCallback(
    async (forceRefresh = false): Promise<string> => {
      const cached = accessTokenRef.current;
      const expMs = accessTokenExpMsRef.current;
      if (
        !forceRefresh &&
        cached &&
        (expMs === null || expMs - Date.now() > TOKEN_REFRESH_BUFFER_MS)
      ) {
        return cached;
      }
      const token = await getNeonSessionToken();
      setCachedToken(token);
      return token;
    },
    [setCachedToken],
  );

  const callWithAuth = useCallback(
    async <T extends { ok: boolean; statusCode?: number }>(
      invoke: (token: string) => Promise<T>,
    ): Promise<T> => {
      const token = await ensureAccessToken(false);
      const res = await invoke(token);
      if (!res.ok && res.statusCode === 401) {
        const refreshed = await ensureAccessToken(true);
        return invoke(refreshed);
      }
      return res;
    },
    [ensureAccessToken],
  );

  const persistPrefs = useCallback(
    (prefs: UserPreferences) => {
      if (!prefsReadyRef.current) return;
      clearPendingPrefsSave();
      prefsTimerRef.current = setTimeout(() => {
        prefsTimerRef.current = null;
        if (!prefsReadyRef.current) return;
        void callWithAuth((token) =>
          saveOwnPreferencesFn({
            headers: { Authorization: `Bearer ${token}` },
            data: prefs,
          }),
        );
      }, PREFS_SAVE_DEBOUNCE_MS);
    },
    [callWithAuth, clearPendingPrefsSave],
  );

  useEffect(() => {
    return () => {
      clearPendingPrefsSave();
    };
  }, [clearPendingPrefsSave]);

  useEffect(() => {
    if (authStatus !== "authenticated" || !currentUser || !prefsReadyRef.current) return;
    persistPrefs({
      favouriteIds,
      recentIds,
      selectedCompanyId,
      selectedBusinessUnitId,
      ...(defaultReportId ? { defaultReportId } : {}),
    });
  }, [
    authStatus,
    currentUser,
    favouriteIds,
    recentIds,
    selectedCompanyId,
    selectedBusinessUnitId,
    defaultReportId,
    persistPrefs,
  ]);

  const claimInitialSuperAdmin = useCallback(
    async (
      name: string,
    ): Promise<{ ok: true; user: AuthUserProfile } | { ok: false; error: string }> => {
      setDeniedMessage(null);
      const token = await ensureAccessToken();
      const res = await claimInitialSuperAdminFn({
        headers: { Authorization: `Bearer ${token}` },
        data: { name: name.trim() },
      });
      if (!res.ok) {
        return { ok: false, error: res.error };
      }
      const user = applyAuthenticatedContext(res.data);
      if (!user) {
        return { ok: false, error: "Could not initialize portal administrator session." };
      }
      return { ok: true, user };
    },
    [applyAuthenticatedContext, ensureAccessToken],
  );

  const signIn = useCallback(
    async (
      email: string,
      password: string,
    ): Promise<{ ok: true; user: AuthUserProfile } | { ok: false; error: string }> => {
      setDeniedMessage(null);
      const result = await getNeonAuthClient().signIn.email({
        email: email.trim(),
        password,
      });
      if (result.error) {
        return { ok: false, error: result.error.message ?? "Neon Auth sign-in failed." };
      }
      const token = await ensureAccessToken(true);
      const res = await getMyPortalContextFn({
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        resetPortalState(res.statusCode === 401 ? "unauthenticated" : "denied", res.error);
        return {
          ok: false,
          error: res.error,
        };
      }
      const user = applyAuthenticatedContext(res.data);
      if (!user) return { ok: false, error: "Your portal account is not authorized." };
      return { ok: true, user };
    },
    [applyAuthenticatedContext, ensureAccessToken, resetPortalState],
  );

  const signOut = useCallback(async () => {
    try {
      const { error } = await getNeonAuthClient().signOut();
      if (error) throw new Error(error.message);
    } finally {
      resetPortalState("unauthenticated", null);
    }
  }, [resetPortalState]);

  const changeOwnPassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const { error } = await getNeonAuthClient().changePassword({
      currentPassword,
      newPassword,
    });
    if (error) throw new Error(error.message);
  }, []);

  const refreshPortalContext = useCallback(async () => {
    const res = await callWithAuth((token) =>
      getMyPortalContextFn({
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    if (!res.ok) {
      if (res.statusCode === 401) {
        resetPortalState("unauthenticated", null);
      } else {
        resetPortalState("denied", res.error);
      }
      return;
    }
    applyAuthenticatedContext(res.data);
  }, [applyAuthenticatedContext, callWithAuth, resetPortalState]);

  const verifyReportAccess = useCallback(
    async (reportId: string) => {
      const res = await callWithAuth((token) =>
        verifyReportAccessFn({
          headers: { Authorization: `Bearer ${token}` },
          data: { reportId },
        }),
      );
      if (!res.ok) {
        return { authorized: false, error: res.error };
      }
      return res.data;
    },
    [callWithAuth],
  );

  const getPowerBiEmbedConfig = useCallback(
    async (
      reportId: string,
    ): Promise<
      { ok: true; data: PowerBiEmbedConfig } | { ok: false; error: string; code: string }
    > => {
      const res = await callWithAuth((token) =>
        getPowerBiEmbedConfigFn({
          headers: { Authorization: `Bearer ${token}` },
          data: { reportId },
        }),
      );
      if (!res.ok) {
        return { ok: false, error: res.error, code: res.code };
      }
      return { ok: true, data: res.data };
    },
    [callWithAuth],
  );

  const recordReportView = useCallback(
    async (reportId: string, viewId: string) => {
      const res = await callWithAuth((token) =>
        recordReportViewFn({
          headers: { Authorization: `Bearer ${token}` },
          data: { reportId, viewId },
        }),
      );
      if (!res.ok) throw new Error(res.error);
    },
    [callWithAuth],
  );

  const getReportViewAudit = useCallback(
    async (range: ReportActivityRange) => {
      const res = await callWithAuth((token) =>
        getReportViewAuditFn({
          headers: { Authorization: `Bearer ${token}` },
          data: { range },
        }),
      );
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    [callWithAuth],
  );

  const selectCompany = useCallback((id: string) => {
    setSelectedCompanyId(id);
    setSelectedBusinessUnitId(ALL_BUSINESS_UNITS);
  }, []);

  const toggleFavourite = useCallback(
    (reportId: string) => setFavouriteIds((prev) => toggleIn(prev, reportId)),
    [],
  );

  const markViewed = useCallback(
    (reportId: string) =>
      setRecentIds((prev) => [reportId, ...prev.filter((id) => id !== reportId)].slice(0, 12)),
    [],
  );

  const clearRecent = useCallback(() => setRecentIds([]), []);
  const setDefaultReportId = useCallback((reportId: string) => {
    setDefaultReportIdState(reportId.trim());
  }, []);

  const saveReport = useCallback(
    async (report: Report) => {
      const res = await callWithAuth((token) =>
        adminSaveReportFn({
          headers: { Authorization: `Bearer ${token}` },
          data: report,
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setReports((prev) => upsert(prev, res.data));
    },
    [callWithAuth],
  );

  const deleteReport = useCallback(
    async (reportId: string) => {
      const res = await callWithAuth((token) =>
        adminDeleteReportFn({
          headers: { Authorization: `Bearer ${token}` },
          data: { reportId },
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      setFavouriteIds((prev) => prev.filter((id) => id !== reportId));
      setRecentIds((prev) => prev.filter((id) => id !== reportId));
      setDefaultReportIdState((prev) => (prev === reportId ? "" : prev));
      setUsers((prev) =>
        prev.map((u) => ({ ...u, reportIds: u.reportIds.filter((id) => id !== reportId) })),
      );
    },
    [callWithAuth],
  );

  const addCompany = useCallback(
    async (company: Company) => {
      const res = await callWithAuth((token) =>
        adminAddCompanyFn({
          headers: { Authorization: `Bearer ${token}` },
          data: company,
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setCompanies((prev) => [...prev, res.data]);
    },
    [callWithAuth],
  );

  const updateCompany = useCallback(
    async (company: Company) => {
      const res = await callWithAuth((token) =>
        adminUpdateCompanyFn({
          headers: { Authorization: `Bearer ${token}` },
          data: company,
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setCompanies((prev) => prev.map((c) => (c.id === res.data.id ? res.data : c)));
    },
    [callWithAuth],
  );

  const deleteCompany = useCallback(
    async (companyId: string) => {
      const res = await callWithAuth((token) =>
        adminDeleteCompanyFn({
          headers: { Authorization: `Bearer ${token}` },
          data: { companyId },
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setCompanies((prev) => {
        const next = prev.filter((c) => c.id !== companyId);
        setSelectedCompanyId((curr) => (curr === companyId ? (next[0]?.id ?? "") : curr));
        return next;
      });
    },
    [callWithAuth],
  );

  const addBusinessUnit = useCallback(
    async (unit: BusinessUnit) => {
      const res = await callWithAuth((token) =>
        adminAddBusinessUnitFn({
          headers: { Authorization: `Bearer ${token}` },
          data: unit,
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setBusinessUnits((prev) => [...prev, res.data]);
    },
    [callWithAuth],
  );

  const updateBusinessUnit = useCallback(
    async (input: { id: string; name: string }) => {
      const res = await callWithAuth((token) =>
        adminUpdateBusinessUnitFn({
          headers: { Authorization: `Bearer ${token}` },
          data: input,
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setBusinessUnits((prev) => prev.map((b) => (b.id === res.data.id ? res.data : b)));
    },
    [callWithAuth],
  );

  const deleteBusinessUnit = useCallback(
    async (unitId: string) => {
      const res = await callWithAuth((token) =>
        adminDeleteBusinessUnitFn({
          headers: { Authorization: `Bearer ${token}` },
          data: { unitId },
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setBusinessUnits((prev) => prev.filter((b) => b.id !== unitId));
      setSelectedBusinessUnitId((curr) => (curr === unitId ? ALL_BUSINESS_UNITS : curr));
    },
    [callWithAuth],
  );

  const saveCategory = useCallback(
    async (category: Category) => {
      const res = await callWithAuth((token) =>
        adminSaveCategoryFn({
          headers: { Authorization: `Bearer ${token}` },
          data: category,
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setCategories((prev) => upsert(prev.length ? prev : CATEGORIES, res.data));
    },
    [callWithAuth],
  );

  const deleteCategory = useCallback(
    async (categoryId: string) => {
      const res = await callWithAuth((token) =>
        adminDeleteCategoryFn({
          headers: { Authorization: `Bearer ${token}` },
          data: { categoryId },
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setCategories((prev) => (prev.length ? prev : CATEGORIES).filter((c) => c.id !== categoryId));
    },
    [callWithAuth],
  );

  const createUser = useCallback(
    async (input: CreatePortalUserInput) => {
      const res = await callWithAuth((token) =>
        adminCreateUserFn({
          headers: { Authorization: `Bearer ${token}` },
          data: input,
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setUsers((prev) => upsert(prev, res.data.user));
      return { invited: res.data.invited, accountPath: res.data.accountPath };
    },
    [callWithAuth],
  );

  const generateAccountLink = useCallback(
    async (userId: string) => {
      const res = await callWithAuth((token) =>
        adminGenerateAccountLinkFn({
          headers: { Authorization: `Bearer ${token}` },
          data: { userId },
        }),
      );
      if (!res.ok) throw new Error(res.error);
      return { accountPath: res.data.accountPath };
    },
    [callWithAuth],
  );

  const updateUser = useCallback(
    async (input: UpdatePortalUserInput) => {
      const res = await callWithAuth((token) =>
        adminUpdateUserFn({
          headers: { Authorization: `Bearer ${token}` },
          data: input,
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setUsers((prev) => upsert(prev, res.data));
    },
    [callWithAuth],
  );

  const deleteUser = useCallback(
    async (userId: string) => {
      const res = await callWithAuth((token) =>
        adminDeleteUserFn({
          headers: { Authorization: `Bearer ${token}` },
          data: { userId },
        }),
      );
      if (!res.ok) throw new Error(res.error);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, isActive: false } : u)));
    },
    [callWithAuth],
  );

  const value = useMemo<PortalContextValue>(() => {
    const currentRole = currentUser?.role ?? null;
    const isAdmin = currentRole ? ADMIN_ROLES.includes(currentRole) : false;
    const isSuperAdmin = isSuperAdminRole(currentRole);
    const accessibleReports = currentUser ? accessibleForUser(reports, currentUser) : [];
    const scopedReports = selectedCompanyId
      ? inScope(accessibleReports, selectedCompanyId, selectedBusinessUnitId)
      : [];
    const effectiveCategories = categories.length ? categories : CATEGORIES;
    const companyNameMap = new Map(companies.map((c) => [c.id, c.name]));
    const businessUnitNameMap = new Map(businessUnits.map((b) => [b.id, b.name]));
    const categoryNameMap = new Map(effectiveCategories.map((c) => [c.id, c.name]));

    return {
      authStatus,
      needsInitialSetup,
      deniedMessage,
      currentUser,
      companies,
      businessUnits,
      categories: effectiveCategories,
      reports,
      users,
      currentUserName: currentUser?.name ?? "",
      currentUserEmail: currentUser?.email ?? "",
      currentRole,
      isAdmin,
      isSuperAdmin,
      selectedCompanyId,
      selectedBusinessUnitId,
      favouriteIds,
      recentIds,
      defaultReportId,
      accessibleReports,
      scopedReports,
      companyName: (id) => companyNameMap.get(id) ?? id,
      businessUnitName: (id) =>
        id === ALL_BUSINESS_UNITS ? "All business units" : (businessUnitNameMap.get(id) ?? id),
      categoryName: (id) => categoryNameMap.get(id) ?? "Uncategorised",
      claimInitialSuperAdmin,
      signIn,
      signOut,
      changeOwnPassword,
      refreshPortalContext,
      verifyReportAccess,
      getPowerBiEmbedConfig,
      recordReportView,
      getReportViewAudit,
      selectCompany,
      selectBusinessUnit: setSelectedBusinessUnitId,
      toggleFavourite,
      markViewed,
      clearRecent,
      setDefaultReportId,
      saveReport,
      deleteReport,
      addCompany,
      updateCompany,
      deleteCompany,
      addBusinessUnit,
      updateBusinessUnit,
      deleteBusinessUnit,
      saveCategory,
      deleteCategory,
      createUser,
      generateAccountLink,
      updateUser,
      deleteUser,
    };
  }, [
    authStatus,
    needsInitialSetup,
    deniedMessage,
    currentUser,
    companies,
    businessUnits,
    categories,
    reports,
    users,
    selectedCompanyId,
    selectedBusinessUnitId,
    favouriteIds,
    recentIds,
    defaultReportId,
    claimInitialSuperAdmin,
    signIn,
    signOut,
    changeOwnPassword,
    refreshPortalContext,
    verifyReportAccess,
    getPowerBiEmbedConfig,
    recordReportView,
    getReportViewAudit,
    selectCompany,
    toggleFavourite,
    markViewed,
    clearRecent,
    setDefaultReportId,
    saveReport,
    deleteReport,
    addCompany,
    updateCompany,
    deleteCompany,
    addBusinessUnit,
    updateBusinessUnit,
    deleteBusinessUnit,
    saveCategory,
    deleteCategory,
    createUser,
    generateAccountLink,
    updateUser,
    deleteUser,
  ]);

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error("usePortal must be used inside PortalProvider");
  return ctx;
}
