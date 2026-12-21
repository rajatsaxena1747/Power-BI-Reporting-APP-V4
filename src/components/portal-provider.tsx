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
  adminDeleteReportFn,
  adminDeleteUserFn,
  adminGenerateAccountLinkFn,
  adminSaveReportFn,
  adminUpdateUserFn,
  claimInitialSuperAdminFn,
  getBootstrapStatusFn,
  getMyPortalContextFn,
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
  recordReportView: (reportId: string, viewId: string) => Promise<void>;
  getReportViewAudit: (range: ReportActivityRange) => Promise<ReportViewAuditEntry[]>;
  selectCompany: (id: string) => void;
  selectBusinessUnit: (id: string) => void;
  toggleFavourite: (reportId: string) => void;
  markViewed: (reportId: string) => void;
  saveReport: (report: Report) => Promise<void>;
  deleteReport: (reportId: string) => Promise<void>;
  addCompany: (company: Company) => Promise<void>;
  addBusinessUnit: (unit: BusinessUnit) => Promise<void>;
  createUser: (input: CreatePortalUserInput) => Promise<{ invited: boolean; accountPath: string }>;
  generateAccountLink: (userId: string) => Promise<{ accountPath: string }>;
  updateUser: (input: UpdatePortalUserInput) => Promise<void>;
  deleteUser: (userId: string) => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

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
  const [reports, setReports] = useState<Report[]>([]);
  const [users, setUsers] = useState<PortalUser[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("");
  const [selectedBusinessUnitId, setSelectedBusinessUnitId] = useState<string>(ALL_BUSINESS_UNITS);
  const [favouriteIds, setFavouriteIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);

  // Access token is kept strictly in React memory (never persisted in localStorage/sessionStorage).
  const accessTokenRef = useRef<string | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);
  const prefsReadyRef = useRef(false);

  const resetPortalState = useCallback(
    (nextStatus: AuthStatus, message: string | null = null) => {
      accessTokenRef.current = null;
      loadedUserIdRef.current = null;
      prefsReadyRef.current = false;
      queryClient.clear();
      setCurrentUser(null);
      setCompanies([]);
      setBusinessUnits([]);
      setReports([]);
      setUsers([]);
      setSelectedCompanyId("");
      setSelectedBusinessUnitId(ALL_BUSINESS_UNITS);
      setFavouriteIds([]);
      setRecentIds([]);
      setDeniedMessage(message);
      setAuthStatus(nextStatus);
    },
    [queryClient],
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

      prefsReadyRef.current = false;
      setNeedsInitialSetup(false);
      setCurrentUser(user);
      setCompanies(nextCompanies);
      setBusinessUnits(nextUnits);
      setReports(nextReports);
      setUsers(nextUsers);
      setSelectedCompanyId(nextCompanyId);
      setSelectedBusinessUnitId(nextUnitId);
      setFavouriteIds(nextFavourites);
      setRecentIds(nextRecent);
      setDeniedMessage(null);
      setAuthStatus("authenticated");
      queueMicrotask(() => {
        prefsReadyRef.current = true;
      });
      return user;
    },
    [queryClient, resetPortalState],
  );

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        const bootstrap = await getBootstrapStatusFn();
        if (!bootstrap.ok) throw new Error(bootstrap.error);
        if (!mounted) return;
        configureNeonAuthUrl(bootstrap.data.neonAuthUrl);
        setNeedsInitialSetup(bootstrap.data.needsInitialSetup);

        const session = await getNeonAuthClient().getSession();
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
        accessTokenRef.current = token;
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
  }, [applyAuthenticatedContext, resetPortalState]);

  const ensureAccessToken = useCallback(async (): Promise<string> => {
    const token = await getNeonSessionToken();
    accessTokenRef.current = token;
    return token;
  }, []);

  const persistPrefs = useCallback((prefs: UserPreferences) => {
    const token = accessTokenRef.current;
    if (!token || !prefsReadyRef.current) return;
    void saveOwnPreferencesFn({
      headers: { Authorization: `Bearer ${token}` },
      data: prefs,
    });
  }, []);

  useEffect(() => {
    if (authStatus !== "authenticated" || !currentUser || !prefsReadyRef.current) return;
    persistPrefs({
      favouriteIds,
      recentIds,
      selectedCompanyId,
      selectedBusinessUnitId,
    });
  }, [
    authStatus,
    currentUser,
    favouriteIds,
    recentIds,
    selectedCompanyId,
    selectedBusinessUnitId,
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
      const token = await ensureAccessToken();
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
    const token = await ensureAccessToken();
    const res = await getMyPortalContextFn({
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      if (res.statusCode === 401) {
        resetPortalState("unauthenticated", null);
      } else {
        resetPortalState("denied", res.error);
      }
      return;
    }
    applyAuthenticatedContext(res.data);
  }, [applyAuthenticatedContext, ensureAccessToken, resetPortalState]);

  const verifyReportAccess = useCallback(
    async (reportId: string) => {
      const token = await ensureAccessToken();
      const res = await verifyReportAccessFn({
        headers: { Authorization: `Bearer ${token}` },
        data: { reportId },
      });
      if (!res.ok) {
        return { authorized: false, error: res.error };
      }
      return res.data;
    },
    [ensureAccessToken],
  );

  const recordReportView = useCallback(
    async (reportId: string, viewId: string) => {
      const token = await ensureAccessToken();
      const res = await recordReportViewFn({
        headers: { Authorization: `Bearer ${token}` },
        data: { reportId, viewId },
      });
      if (!res.ok) throw new Error(res.error);
    },
    [ensureAccessToken],
  );

  const getReportViewAudit = useCallback(
    async (range: ReportActivityRange) => {
      const token = await ensureAccessToken();
      const res = await getReportViewAuditFn({
        headers: { Authorization: `Bearer ${token}` },
        data: { range },
      });
      if (!res.ok) throw new Error(res.error);
      return res.data;
    },
    [ensureAccessToken],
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

  const saveReport = useCallback(
    async (report: Report) => {
      const token = await ensureAccessToken();
      const res = await adminSaveReportFn({
        headers: { Authorization: `Bearer ${token}` },
        data: report,
      });
      if (!res.ok) throw new Error(res.error);
      setReports((prev) => upsert(prev, res.data));
    },
    [ensureAccessToken],
  );

  const deleteReport = useCallback(
    async (reportId: string) => {
      const token = await ensureAccessToken();
      const res = await adminDeleteReportFn({
        headers: { Authorization: `Bearer ${token}` },
        data: { reportId },
      });
      if (!res.ok) throw new Error(res.error);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      setFavouriteIds((prev) => prev.filter((id) => id !== reportId));
      setRecentIds((prev) => prev.filter((id) => id !== reportId));
      setUsers((prev) =>
        prev.map((u) => ({ ...u, reportIds: u.reportIds.filter((id) => id !== reportId) })),
      );
    },
    [ensureAccessToken],
  );

  const addCompany = useCallback(
    async (company: Company) => {
      const token = await ensureAccessToken();
      const res = await adminAddCompanyFn({
        headers: { Authorization: `Bearer ${token}` },
        data: company,
      });
      if (!res.ok) throw new Error(res.error);
      setCompanies((prev) => [...prev, res.data]);
    },
    [ensureAccessToken],
  );

  const addBusinessUnit = useCallback(
    async (unit: BusinessUnit) => {
      const token = await ensureAccessToken();
      const res = await adminAddBusinessUnitFn({
        headers: { Authorization: `Bearer ${token}` },
        data: unit,
      });
      if (!res.ok) throw new Error(res.error);
      setBusinessUnits((prev) => [...prev, res.data]);
    },
    [ensureAccessToken],
  );

  const createUser = useCallback(
    async (input: CreatePortalUserInput) => {
      const token = await ensureAccessToken();
      const res = await adminCreateUserFn({
        headers: { Authorization: `Bearer ${token}` },
        data: input,
      });
      if (!res.ok) throw new Error(res.error);
      setUsers((prev) => upsert(prev, res.data.user));
      return { invited: res.data.invited, accountPath: res.data.accountPath };
    },
    [ensureAccessToken],
  );

  const generateAccountLink = useCallback(
    async (userId: string) => {
      const token = await ensureAccessToken();
      const res = await adminGenerateAccountLinkFn({
        headers: { Authorization: `Bearer ${token}` },
        data: { userId },
      });
      if (!res.ok) throw new Error(res.error);
      return { accountPath: res.data.accountPath };
    },
    [ensureAccessToken],
  );

  const updateUser = useCallback(
    async (input: UpdatePortalUserInput) => {
      const token = await ensureAccessToken();
      const res = await adminUpdateUserFn({
        headers: { Authorization: `Bearer ${token}` },
        data: input,
      });
      if (!res.ok) throw new Error(res.error);
      setUsers((prev) => upsert(prev, res.data));
    },
    [ensureAccessToken],
  );

  const deleteUser = useCallback(
    async (userId: string) => {
      const token = await ensureAccessToken();
      const res = await adminDeleteUserFn({
        headers: { Authorization: `Bearer ${token}` },
        data: { userId },
      });
      if (!res.ok) throw new Error(res.error);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, isActive: false } : u)));
    },
    [ensureAccessToken],
  );

  const value = useMemo<PortalContextValue>(() => {
    const currentRole = currentUser?.role ?? null;
    const isAdmin = currentRole ? ADMIN_ROLES.includes(currentRole) : false;
    const isSuperAdmin = isSuperAdminRole(currentRole);
    const accessibleReports = currentUser ? accessibleForUser(reports, currentUser) : [];
    const scopedReports = selectedCompanyId
      ? inScope(accessibleReports, selectedCompanyId, selectedBusinessUnitId)
      : [];

    return {
      authStatus,
      needsInitialSetup,
      deniedMessage,
      currentUser,
      companies,
      businessUnits,
      categories: CATEGORIES,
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
      accessibleReports,
      scopedReports,
      companyName: (id) => companies.find((c) => c.id === id)?.name ?? id,
      businessUnitName: (id) =>
        id === ALL_BUSINESS_UNITS
          ? "All business units"
          : (businessUnits.find((b) => b.id === id)?.name ?? id),
      categoryName: (id) => CATEGORIES.find((c) => c.id === id)?.name ?? "Uncategorised",
      claimInitialSuperAdmin,
      signIn,
      signOut,
      changeOwnPassword,
      refreshPortalContext,
      verifyReportAccess,
      recordReportView,
      getReportViewAudit,
      selectCompany,
      selectBusinessUnit: setSelectedBusinessUnitId,
      toggleFavourite,
      markViewed,
      saveReport,
      deleteReport,
      addCompany,
      addBusinessUnit,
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
    reports,
    users,
    selectedCompanyId,
    selectedBusinessUnitId,
    favouriteIds,
    recentIds,
    claimInitialSuperAdmin,
    signIn,
    signOut,
    changeOwnPassword,
    refreshPortalContext,
    verifyReportAccess,
    recordReportView,
    getReportViewAudit,
    selectCompany,
    toggleFavourite,
    markViewed,
    saveReport,
    deleteReport,
    addCompany,
    addBusinessUnit,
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
