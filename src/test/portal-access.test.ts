import { beforeEach, describe, expect, it } from "vitest";

import {
  accessibleFor,
  accessibleForUser,
  backfillMissingReportViewEvents,
  canAccessReport,
  incrementReportViewCounter,
  inScope,
  INITIAL_REPORTS,
  normalizePortalRole,
  parsePublicEmbedUrl,
  pickPrimaryRole,
  sanitizeRedirectPath,
  summarizeReportViewEvents,
  type AuthUserProfile,
  type Report,
} from "@/lib/portal-data";
import { findPortalProfileForIdentity } from "@/lib/portal-auth";

const base = INITIAL_REPORTS[0] as Report;

const makeUser = (overrides: Partial<AuthUserProfile> = {}): AuthUserProfile => ({
  id: "user-1",
  name: "Test User",
  email: "user@example.com",
  role: "Report Viewer",
  roles: ["Report Viewer"],
  isActive: true,
  companyIds: ["bbpl"],
  businessUnitIds: ["le2"],
  reportIds: [],
  ...overrides,
});

describe("report access", () => {
  it("hides a report from roles it is not visible to", () => {
    const r: Report = { ...base, visibleRoles: ["Department Manager"] };
    expect(accessibleFor([r], "Report Viewer")).toEqual([]);
    expect(accessibleFor([r], "Department Manager")).toEqual([r]);
  });

  it("lets administrators see every active report", () => {
    const r: Report = { ...base, visibleRoles: [] };
    expect(accessibleFor([r], "Super Administrator")).toEqual([r]);
    expect(accessibleFor([r], "Company Administrator")).toEqual([r]);
  });

  it("hides deactivated reports from everyone", () => {
    const r: Report = { ...base, active: false };
    expect(accessibleFor([r], "Super Administrator")).toEqual([]);
  });

  it("limits reports to the selected company and business unit", () => {
    const r: Report = { ...base, companyId: "bbpl", businessUnitIds: ["le2"] };
    expect(inScope([r], "bbpl", "le2")).toEqual([r]);
    expect(inScope([r], "bbpl", "brly")).toEqual([]);
    expect(inScope([r], "bbpl", "all")).toEqual([r]);
    expect(inScope([r], "other", "all")).toEqual([]);
  });
});

describe("report view counters", () => {
  it("backfills legacy totals at their last recorded open without duplicating tracked events", () => {
    const counters = {
      pair: {
        userId: "user-1",
        reportId: "report-1",
        viewCount: 4,
        lastViewedAt: "2026-12-19T12:00:00.000Z",
        lastViewId: "last-view",
      },
    };
    const events = {
      existing1: {
        userId: "user-1",
        reportId: "report-1",
        viewedAt: "2026-12-19T11:00:00.000Z",
      },
      existing2: {
        userId: "user-1",
        reportId: "report-1",
        viewedAt: "2026-12-19T11:30:00.000Z",
      },
    };

    const migrated = backfillMissingReportViewEvents(counters, events, Date.parse("2026-12-18"));
    const migratedAgain = backfillMissingReportViewEvents(
      counters,
      migrated,
      Date.parse("2026-12-18"),
    );

    expect(Object.keys(migrated)).toHaveLength(4);
    expect(Object.keys(migratedAgain)).toHaveLength(4);
    expect(
      Object.values(migrated).filter((event) => event.viewedAt === "2026-12-19T12:00:00.000Z"),
    ).toHaveLength(2);
  });

  it("counts unique opens and ignores a duplicate event id", () => {
    const first = incrementReportViewCounter(undefined, {
      userId: "user-1",
      reportId: "report-1",
      viewId: "event-1",
      viewedAt: "2026-12-19T10:00:00.000Z",
    });
    const duplicate = incrementReportViewCounter(first, {
      userId: "user-1",
      reportId: "report-1",
      viewId: "event-1",
      viewedAt: "2026-12-19T10:00:01.000Z",
    });
    const second = incrementReportViewCounter(duplicate, {
      userId: "user-1",
      reportId: "report-1",
      viewId: "event-2",
      viewedAt: "2026-12-19T10:05:00.000Z",
    });

    expect(duplicate).toBe(first);
    expect(second.viewCount).toBe(2);
    expect(second.lastViewedAt).toBe("2026-12-19T10:05:00.000Z");
  });

  it("summarizes only opens within the selected rolling window", () => {
    const now = new Date("2026-12-19T12:00:00.000Z");
    const events = [
      { userId: "user-1", reportId: "report-1", viewedAt: "2026-12-18T12:00:00.000Z" },
      { userId: "user-2", reportId: "report-1", viewedAt: "2026-12-17T12:00:00.000Z" },
      { userId: "user-1", reportId: "report-1", viewedAt: "2026-12-10T12:00:00.000Z" },
      { userId: "user-1", reportId: "report-1", viewedAt: "2026-11-15T12:00:00.000Z" },
      { userId: "user-1", reportId: "report-1", viewedAt: "2026-09-10T12:00:00.000Z" },
    ];

    const week = summarizeReportViewEvents(events, "week", now);
    const month = summarizeReportViewEvents(events, "month", now);
    const quarter = summarizeReportViewEvents(events, "quarter", now);

    expect(week).toHaveLength(2);
    expect(week.find((entry) => entry.userId === "user-1")?.viewCount).toBe(1);
    expect(month.find((entry) => entry.userId === "user-1")?.viewCount).toBe(2);
    expect(quarter.find((entry) => entry.userId === "user-1")?.viewCount).toBe(3);
    expect(quarter.find((entry) => entry.userId === "user-1")?.lastViewedAt).toBe(
      "2026-12-18T12:00:00.000Z",
    );
  });
});

describe("per-user authorization (canAccessReport)", () => {
  it("blocks inactive users even if they have an admin role", () => {
    const user = makeUser({ role: "Super Administrator", isActive: false });
    expect(canAccessReport(base, user)).toBe(false);
    expect(accessibleForUser([base], user)).toEqual([]);
  });

  it("allows Super Administrator across all companies", () => {
    const otherCompanyReport: Report = { ...base, companyId: "other-co" };
    const superAdmin = makeUser({ role: "Super Administrator", companyIds: [] });
    expect(canAccessReport(otherCompanyReport, superAdmin)).toBe(true);
  });

  it("prevents Company Administrator from accessing another company's report", () => {
    const ownReport: Report = { ...base, companyId: "bbpl" };
    const otherReport: Report = { ...base, companyId: "other-co" };
    const companyAdmin = makeUser({
      role: "Company Administrator",
      companyIds: ["bbpl"],
      businessUnitIds: [],
    });
    expect(canAccessReport(ownReport, companyAdmin)).toBe(true);
    expect(canAccessReport(otherReport, companyAdmin)).toBe(false);
  });

  it("enforces business unit and explicit reportIds restrictions for viewers", () => {
    const le2Report: Report = { ...base, id: "r1", companyId: "bbpl", businessUnitIds: ["le2"] };
    const brlyReport: Report = { ...base, id: "r2", companyId: "bbpl", businessUnitIds: ["brly"] };
    const restrictedViewer = makeUser({
      role: "Report Viewer",
      companyIds: ["bbpl"],
      businessUnitIds: ["le2"],
      reportIds: ["r1"],
    });
    expect(canAccessReport(le2Report, restrictedViewer)).toBe(true);
    expect(canAccessReport(brlyReport, restrictedViewer)).toBe(false);

    const otherLe2Report: Report = {
      ...base,
      id: "r3",
      companyId: "bbpl",
      businessUnitIds: ["le2"],
    };
    expect(canAccessReport(otherLe2Report, restrictedViewer)).toBe(false);
  });
});

describe("role normalization and redirect sanitization", () => {
  it("normalizes role slugs and labels", () => {
    expect(normalizePortalRole("super_admin")).toBe("Super Administrator");
    expect(normalizePortalRole("admin")).toBe("Company Administrator");
    expect(normalizePortalRole("viewer")).toBe("Report Viewer");
    expect(normalizePortalRole("Company Administrator")).toBe("Company Administrator");
    expect(normalizePortalRole("unknown_role")).toBeNull();
    expect(pickPrimaryRole(["Report Viewer", "Company Administrator"])).toBe(
      "Company Administrator",
    );
  });

  it("sanitizes post-login redirect paths against open redirects and auth loops", () => {
    expect(sanitizeRedirectPath("/reports/sales-dashboard")).toBe("/reports/sales-dashboard");
    expect(sanitizeRedirectPath("/admin?tab=users")).toBe("/admin?tab=users");
    expect(sanitizeRedirectPath("https://evil.example")).toBe("/");
    expect(sanitizeRedirectPath("//evil.example")).toBe("/");
    expect(sanitizeRedirectPath("/login?redirect=/")).toBe("/");
    expect(sanitizeRedirectPath("/reset-password")).toBe("/");
  });
});

describe("public embed link", () => {
  const link = "https://app.powerbi.com/view?r=abc123";

  it("reads the link from pasted Power BI embed code", () => {
    const code = `<iframe title="Sale Comparison Dashboard" width="600" src="${link}" frameborder="0"></iframe>`;
    expect(parsePublicEmbedUrl(code)).toBe(link);
    expect(parsePublicEmbedUrl(`  ${link} `)).toBe(link);
  });

  it("rejects anything that is not a Power BI embed link", () => {
    expect(parsePublicEmbedUrl("https://example.com/view?r=abc123")).toBe("");
    expect(parsePublicEmbedUrl("http://app.powerbi.com/view?r=abc123")).toBe("");
    expect(parsePublicEmbedUrl("https://app.powerbi.com/view")).toBe("");
    expect(parsePublicEmbedUrl("javascript:alert(1)")).toBe("");
  });
});

describe("Neon Auth portal identity mapping", () => {
  const profile = {
    id: "portal-user-1",
    email: "person@example.com",
    authUserId: null,
  };

  it("links a verified Neon identity to its pre-provisioned portal profile", () => {
    expect(
      findPortalProfileForIdentity(
        { id: "neon-user-1", email: "PERSON@example.com", emailVerified: true },
        [profile],
      ),
    ).toBe(profile);
  });

  it("rejects unverified and unprovisioned identities", () => {
    expect(
      findPortalProfileForIdentity(
        { id: "neon-user-1", email: "person@example.com", emailVerified: false },
        [profile],
      ),
    ).toBeNull();
    expect(
      findPortalProfileForIdentity(
        { id: "neon-user-2", email: "other@example.com", emailVerified: true },
        [profile],
      ),
    ).toBeNull();
  });

  it("does not allow a different identity to claim a linked profile", () => {
    const linked = { ...profile, authUserId: "neon-user-1" };
    expect(
      findPortalProfileForIdentity(
        { id: "neon-user-2", email: "person@example.com", emailVerified: true },
        [linked],
      ),
    ).toBeNull();
    expect(
      findPortalProfileForIdentity(
        { id: "neon-user-1", email: "changed@example.com", emailVerified: true },
        [linked],
      ),
    ).toBeNull();
  });

  it("rejects ambiguous email matches instead of linking an arbitrary portal profile", () => {
    const duplicate = { ...profile, id: "portal-user-2" };
    expect(
      findPortalProfileForIdentity(
        { id: "neon-user-1", email: "person@example.com", emailVerified: true },
        [profile, duplicate],
      ),
    ).toBeNull();
  });
});
