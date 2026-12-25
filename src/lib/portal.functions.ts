import { createServerFn } from "@tanstack/react-start";
import {
  deleteCookie,
  getCookie,
  getRequestHeader,
  getRequestProtocol,
  setCookie,
} from "@tanstack/react-start/server";
import { z } from "zod";

import {
  ROLES,
  REPORT_ACTIVITY_RANGES,
  type BusinessUnit,
  type Category,
  type Company,
  type PortalContextPayload,
  type PortalUser,
  type PowerBiEmbedConfig,
  type Report,
  type ReportViewAuditEntry,
  type UserPreferences,
} from "@/lib/portal-data";

export type ServerResult<T> =
  { ok: true; data: T } | { ok: false; error: string; code: string; statusCode: number };

function toErrorResult<T>(err: unknown): ServerResult<T> {
  if (
    err != null &&
    typeof err === "object" &&
    "statusCode" in err &&
    "code" in err &&
    err instanceof Error
  ) {
    const typed = err as Error & { statusCode: number; code: string };
    return { ok: false, error: typed.message, code: typed.code, statusCode: typed.statusCode };
  }
  if (err instanceof z.ZodError) {
    const first = err.issues[0]?.message ?? "Please check the entered details.";
    return { ok: false, error: first, code: "VALIDATION_ERROR", statusCode: 400 };
  }
  const message = err instanceof Error ? err.message : "Request failed.";
  return { ok: false, error: message, code: "SERVER_ERROR", statusCode: 500 };
}

function checkSameOrigin(
  assertFn: (headers: {
    origin?: string | undefined;
    host?: string | undefined;
    forwardedHost?: string | undefined;
  }) => void,
) {
  assertFn({
    origin: getRequestHeader("origin"),
    host: getRequestHeader("host"),
    forwardedHost: getRequestHeader("x-forwarded-host"),
  });
}

export const getBootstrapStatusFn = createServerFn({ method: "POST" }).handler(async () => {
  try {
    const { getBootstrapStatus } = await import("@/server/portal.server");
    return { ok: true, data: await getBootstrapStatus() } as ServerResult<{
      needsInitialSetup: boolean;
      neonAuthUrl: string;
    }>;
  } catch (err) {
    return toErrorResult<{ needsInitialSetup: boolean; neonAuthUrl: string }>(err);
  }
});

export const claimInitialSuperAdminFn = createServerFn({ method: "POST" })
  .validator(z.object({ name: z.string().trim().min(1).max(100) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { assertSameOriginRequest, claimInitialSuperAdmin } =
        await import("@/server/portal.server");
      checkSameOrigin(assertSameOriginRequest);
      const context = await claimInitialSuperAdmin(authHeader, data);
      return { ok: true, data: context } as ServerResult<PortalContextPayload>;
    } catch (err) {
      return toErrorResult<PortalContextPayload>(err);
    }
  });

export const getMyPortalContextFn = createServerFn({ method: "POST" }).handler(async () => {
  try {
    const authHeader = getRequestHeader("authorization");
    const { getMyPortalContext } = await import("@/server/portal.server");
    const payload = await getMyPortalContext(authHeader);
    return { ok: true, data: payload } as ServerResult<PortalContextPayload>;
  } catch (err) {
    return toErrorResult<PortalContextPayload>(err);
  }
});

export const verifyReportAccessFn = createServerFn({ method: "POST" })
  .validator(z.object({ reportId: z.string().trim().min(1) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { verifyReportAccess } = await import("@/server/portal.server");
      const result = await verifyReportAccess(authHeader, data.reportId);
      return { ok: true, data: result } as ServerResult<typeof result>;
    } catch (err) {
      return toErrorResult<{ authorized: boolean; report?: Report }>(err);
    }
  });

export const getPowerBiEmbedConfigFn = createServerFn({ method: "POST" })
  .validator(z.object({ reportId: z.string().trim().min(1) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { getPowerBiEmbedConfig } = await import("@/server/powerbi.server");
      const config = await getPowerBiEmbedConfig(authHeader, data.reportId);
      return { ok: true, data: config } as ServerResult<PowerBiEmbedConfig>;
    } catch (err) {
      return toErrorResult<PowerBiEmbedConfig>(err);
    }
  });

export const recordReportViewFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      reportId: z.string().trim().min(1),
      viewId: z.string().uuid(),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { recordReportView } = await import("@/server/portal.server");
      const recorded = await recordReportView(authHeader, data);
      return { ok: true, data: recorded } as ServerResult<boolean>;
    } catch (err) {
      return toErrorResult<boolean>(err);
    }
  });

export const getReportViewAuditFn = createServerFn({ method: "POST" })
  .validator(z.object({ range: z.enum(REPORT_ACTIVITY_RANGES) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { getReportViewAudit } = await import("@/server/portal.server");
      const entries = await getReportViewAudit(authHeader, data.range);
      return { ok: true, data: entries } as ServerResult<ReportViewAuditEntry[]>;
    } catch (err) {
      return toErrorResult<ReportViewAuditEntry[]>(err);
    }
  });

export const saveOwnPreferencesFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      favouriteIds: z.array(z.string().trim().min(1)).max(200),
      recentIds: z.array(z.string().trim().min(1)).max(24),
      selectedCompanyId: z.string().trim().max(120),
      selectedBusinessUnitId: z.string().trim().max(120),
      defaultReportId: z.string().trim().max(120).optional(),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { saveOwnPreferences } = await import("@/server/portal.server");
      const saved = await saveOwnPreferences(authHeader, data);
      return { ok: true, data: saved } as ServerResult<UserPreferences>;
    } catch (err) {
      return toErrorResult<UserPreferences>(err);
    }
  });

export const adminCreateUserFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().trim().min(1).max(100),
      email: z.string().trim().email().max(255),
      role: z.enum(ROLES),
      companyIds: z.array(z.string().trim().min(1)).default([]),
      businessUnitIds: z.array(z.string().trim().min(1)).default([]),
      reportIds: z.array(z.string().trim().min(1)).default([]),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminCreateUser } = await import("@/server/portal.server");
      const result = await adminCreateUser(authHeader, data);
      return { ok: true, data: result } as ServerResult<{
        user: PortalUser;
        invited: boolean;
        accountPath: string;
      }>;
    } catch (err) {
      return toErrorResult<{ user: PortalUser; invited: boolean; accountPath: string }>(err);
    }
  });

export const adminGenerateAccountLinkFn = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().trim().min(1) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminGenerateAccountLink } = await import("@/server/portal.server");
      const result = await adminGenerateAccountLink(authHeader, data.userId);
      return { ok: true, data: result } as ServerResult<{ accountPath: string }>;
    } catch (err) {
      return toErrorResult<{ accountPath: string }>(err);
    }
  });

export const adminUpdateUserFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().trim().min(1),
      name: z.string().trim().min(1).max(100),
      role: z.enum(ROLES),
      isActive: z.boolean(),
      companyIds: z.array(z.string().trim().min(1)).default([]),
      businessUnitIds: z.array(z.string().trim().min(1)).default([]),
      reportIds: z.array(z.string().trim().min(1)).default([]),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminUpdateUser } = await import("@/server/portal.server");
      const updated = await adminUpdateUser(authHeader, data);
      return { ok: true, data: updated } as ServerResult<PortalUser>;
    } catch (err) {
      return toErrorResult<PortalUser>(err);
    }
  });

export const adminDeleteUserFn = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().trim().min(1) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminDeleteUser } = await import("@/server/portal.server");
      await adminDeleteUser(authHeader, data.userId);
      return { ok: true, data: true } as ServerResult<boolean>;
    } catch (err) {
      return toErrorResult<boolean>(err);
    }
  });

export const adminSaveReportFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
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
    }),
  )
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminSaveReport } = await import("@/server/portal.server");
      const saved = await adminSaveReport(authHeader, data);
      return { ok: true, data: saved } as ServerResult<Report>;
    } catch (err) {
      return toErrorResult<Report>(err);
    }
  });

export const adminDeleteReportFn = createServerFn({ method: "POST" })
  .validator(z.object({ reportId: z.string().trim().min(1) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminDeleteReport } = await import("@/server/portal.server");
      await adminDeleteReport(authHeader, data.reportId);
      return { ok: true, data: true } as ServerResult<boolean>;
    } catch (err) {
      return toErrorResult<boolean>(err);
    }
  });

export const adminAddCompanyFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().trim().min(1), name: z.string().trim().min(1).max(120) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminAddCompany } = await import("@/server/portal.server");
      const added = await adminAddCompany(authHeader, data);
      return { ok: true, data: added } as ServerResult<Company>;
    } catch (err) {
      return toErrorResult<Company>(err);
    }
  });

export const adminAddBusinessUnitFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().trim().min(1),
      companyId: z.string().trim().min(1),
      name: z.string().trim().min(1).max(60),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminAddBusinessUnit } = await import("@/server/portal.server");
      const added = await adminAddBusinessUnit(authHeader, data);
      return { ok: true, data: added } as ServerResult<BusinessUnit>;
    } catch (err) {
      return toErrorResult<BusinessUnit>(err);
    }
  });

export const adminUpdateCompanyFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().trim().min(1), name: z.string().trim().min(1).max(120) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminUpdateCompany } = await import("@/server/portal.server");
      const updated = await adminUpdateCompany(authHeader, data);
      return { ok: true, data: updated } as ServerResult<Company>;
    } catch (err) {
      return toErrorResult<Company>(err);
    }
  });

export const adminDeleteCompanyFn = createServerFn({ method: "POST" })
  .validator(z.object({ companyId: z.string().trim().min(1) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminDeleteCompany } = await import("@/server/portal.server");
      await adminDeleteCompany(authHeader, data.companyId);
      return { ok: true, data: true } as ServerResult<boolean>;
    } catch (err) {
      return toErrorResult<boolean>(err);
    }
  });

export const adminUpdateBusinessUnitFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().trim().min(1), name: z.string().trim().min(1).max(60) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminUpdateBusinessUnit } = await import("@/server/portal.server");
      const updated = await adminUpdateBusinessUnit(authHeader, data);
      return { ok: true, data: updated } as ServerResult<BusinessUnit>;
    } catch (err) {
      return toErrorResult<BusinessUnit>(err);
    }
  });

export const adminDeleteBusinessUnitFn = createServerFn({ method: "POST" })
  .validator(z.object({ unitId: z.string().trim().min(1) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminDeleteBusinessUnit } = await import("@/server/portal.server");
      await adminDeleteBusinessUnit(authHeader, data.unitId);
      return { ok: true, data: true } as ServerResult<boolean>;
    } catch (err) {
      return toErrorResult<boolean>(err);
    }
  });

export const adminSaveCategoryFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z
        .string()
        .trim()
        .min(1)
        .max(64)
        .regex(/^[a-z0-9-]+$/i, "Category ID may only contain letters, numbers, and hyphens."),
      name: z.string().trim().min(1).max(60),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminSaveCategory } = await import("@/server/portal.server");
      const saved = await adminSaveCategory(authHeader, data);
      return { ok: true, data: saved } as ServerResult<Category>;
    } catch (err) {
      return toErrorResult<Category>(err);
    }
  });

export const adminDeleteCategoryFn = createServerFn({ method: "POST" })
  .validator(z.object({ categoryId: z.string().trim().min(1) }))
  .handler(async ({ data }) => {
    try {
      const authHeader = getRequestHeader("authorization");
      const { adminDeleteCategory } = await import("@/server/portal.server");
      await adminDeleteCategory(authHeader, data.categoryId);
      return { ok: true, data: true } as ServerResult<boolean>;
    } catch (err) {
      return toErrorResult<boolean>(err);
    }
  });

type LocalSessionPayload = {
  session: { id: string };
  user: { id: string; name: string; email: string; emailVerified: boolean };
  token: string;
};

function isHttpsRequest(): boolean {
  const forwardedProto = getRequestHeader("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwardedProto) return forwardedProto === "https";
  try {
    return getRequestProtocol() === "https";
  } catch {
    return false;
  }
}

function setLocalAuthCookie(name: string, token: string): void {
  const secure = isHttpsRequest();
  setCookie(name, token, {
    httpOnly: true,
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
    sameSite: secure ? "none" : "lax",
    secure,
  });
}

function clearLocalAuthCookie(name: string): void {
  const secure = isHttpsRequest();
  deleteCookie(name, {
    httpOnly: true,
    path: "/",
    sameSite: secure ? "none" : "lax",
    secure,
  });
}

export const localAuthGetSessionFn = createServerFn({ method: "POST" }).handler(async () => {
  try {
    const { LOCAL_AUTH_COOKIE_NAME, localAuthGetSession } =
      await import("@/server/local-auth.server");
    const cookieToken = getCookie(LOCAL_AUTH_COOKIE_NAME);
    const session = localAuthGetSession(cookieToken);
    return { ok: true, data: session } as ServerResult<LocalSessionPayload | null>;
  } catch (err) {
    return toErrorResult<LocalSessionPayload | null>(err);
  }
});

export const localAuthSignUpFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().trim().min(1).max(100),
      email: z.string().trim().email().max(255),
      password: z.string().min(8).max(256),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const { assertSameOriginRequest } = await import("@/server/portal.server");
      const { LOCAL_AUTH_COOKIE_NAME, localAuthSignUp } =
        await import("@/server/local-auth.server");
      checkSameOrigin(assertSameOriginRequest);
      const result = localAuthSignUp(data);
      setLocalAuthCookie(LOCAL_AUTH_COOKIE_NAME, result.token);
      return { ok: true, data: result } as ServerResult<{
        user: { id: string; name: string; email: string; emailVerified: boolean };
        token: string;
      }>;
    } catch (err) {
      return toErrorResult<{
        user: { id: string; name: string; email: string; emailVerified: boolean };
        token: string;
      }>(err);
    }
  });

export const localAuthSignInFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      email: z.string().trim().email().max(255),
      password: z.string().min(1).max(256),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const { assertSameOriginRequest } = await import("@/server/portal.server");
      const { LOCAL_AUTH_COOKIE_NAME, localAuthSignIn } =
        await import("@/server/local-auth.server");
      checkSameOrigin(assertSameOriginRequest);
      const result = localAuthSignIn(data);
      setLocalAuthCookie(LOCAL_AUTH_COOKIE_NAME, result.token);
      return { ok: true, data: result } as ServerResult<{
        user: { id: string; name: string; email: string; emailVerified: boolean };
        token: string;
      }>;
    } catch (err) {
      return toErrorResult<{
        user: { id: string; name: string; email: string; emailVerified: boolean };
        token: string;
      }>(err);
    }
  });

export const localAuthSignOutFn = createServerFn({ method: "POST" }).handler(async () => {
  try {
    const { assertSameOriginRequest } = await import("@/server/portal.server");
    const { LOCAL_AUTH_COOKIE_NAME, localAuthSignOut } = await import("@/server/local-auth.server");
    checkSameOrigin(assertSameOriginRequest);
    const cookieToken = getCookie(LOCAL_AUTH_COOKIE_NAME);
    const authHeader = getRequestHeader("authorization");
    const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
    localAuthSignOut(bearer || cookieToken);
    clearLocalAuthCookie(LOCAL_AUTH_COOKIE_NAME);
    return { ok: true, data: true } as ServerResult<boolean>;
  } catch (err) {
    return toErrorResult<boolean>(err);
  }
});

export const localAuthChangePasswordFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      currentPassword: z.string().min(1).max(256),
      newPassword: z.string().min(8).max(256),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const { assertSameOriginRequest } = await import("@/server/portal.server");
      const { LOCAL_AUTH_COOKIE_NAME, localAuthChangePassword } =
        await import("@/server/local-auth.server");
      checkSameOrigin(assertSameOriginRequest);
      const cookieToken = getCookie(LOCAL_AUTH_COOKIE_NAME);
      const authHeader = getRequestHeader("authorization");
      const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
      localAuthChangePassword(bearer || cookieToken, data);
      return { ok: true, data: true } as ServerResult<boolean>;
    } catch (err) {
      return toErrorResult<boolean>(err);
    }
  });

export const localAuthRequestPasswordResetFn = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().trim().email().max(255) }))
  .handler(async ({ data }) => {
    try {
      const { assertSameOriginRequest } = await import("@/server/portal.server");
      const { localAuthRequestPasswordReset } = await import("@/server/local-auth.server");
      checkSameOrigin(assertSameOriginRequest);
      localAuthRequestPasswordReset(data.email);
      return { ok: true, data: true } as ServerResult<boolean>;
    } catch (err) {
      return toErrorResult<boolean>(err);
    }
  });

export const localAuthResetPasswordFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      token: z.string().trim().min(1),
      newPassword: z.string().min(8).max(256),
    }),
  )
  .handler(async ({ data }) => {
    try {
      const { assertSameOriginRequest } = await import("@/server/portal.server");
      const { localAuthResetPassword } = await import("@/server/local-auth.server");
      checkSameOrigin(assertSameOriginRequest);
      localAuthResetPassword(data);
      return { ok: true, data: true } as ServerResult<boolean>;
    } catch (err) {
      return toErrorResult<boolean>(err);
    }
  });
