import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isGuid, isValidPowerBiEmbedUrl } from "@/lib/portal-data";
import { getPowerBiEmbedConfig, resetPowerBiTokenCacheForTests } from "@/server/powerbi.server";
import * as portalServer from "@/server/portal.server";

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111";
const REPORT_ID = "22222222-2222-4222-8222-222222222222";
const TENANT_ID = "33333333-3333-4333-8333-333333333333";
const CLIENT_ID = "44444444-4444-4444-8444-444444444444";

const SAMPLE_REPORT = {
  id: "sales-dashboard",
  name: "Sales Dashboard",
  description: "Overall sales",
  categoryId: "sales",
  companyId: "bbpl",
  businessUnitIds: ["le2"],
  workspaceId: WORKSPACE_ID,
  powerBiReportId: REPORT_ID,
  publicEmbedUrl: "",
  active: true,
  visibleRoles: ["Report Viewer" as const],
  addedAt: "2026-12-01",
};

describe("Power BI helpers", () => {
  it("validates GUID values strictly", () => {
    expect(isGuid(WORKSPACE_ID)).toBe(true);
    expect(isGuid(`  ${REPORT_ID.toUpperCase()}  `)).toBe(true);
    expect(isGuid("../other/path")).toBe(false);
    expect(isGuid("not-a-guid")).toBe(false);
    expect(isGuid("")).toBe(false);
  });

  it("accepts only https Power BI reportEmbed URLs", () => {
    expect(
      isValidPowerBiEmbedUrl(
        `https://app.powerbi.com/reportEmbed?reportId=${REPORT_ID}&groupId=${WORKSPACE_ID}`,
      ),
    ).toBe(true);
    expect(
      isValidPowerBiEmbedUrl(`https://evil.example.com/reportEmbed?reportId=${REPORT_ID}`),
    ).toBe(false);
    expect(isValidPowerBiEmbedUrl(`http://app.powerbi.com/reportEmbed?reportId=${REPORT_ID}`)).toBe(
      false,
    );
    expect(isValidPowerBiEmbedUrl("https://app.powerbi.com/view?r=abc")).toBe(false);
    expect(isValidPowerBiEmbedUrl("javascript:alert(1)")).toBe(false);
  });
});

describe("getPowerBiEmbedConfig", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetPowerBiTokenCacheForTests();
    vi.restoreAllMocks();
    process.env["POWERBI_TENANT_ID"] = TENANT_ID;
    process.env["POWERBI_CLIENT_ID"] = CLIENT_ID;
    process.env["POWERBI_CLIENT_SECRET"] = "test-secret";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it("rejects unauthorized callers before calling Microsoft APIs", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(portalServer, "verifyReportAccess").mockResolvedValue({ authorized: false });

    await expect(getPowerBiEmbedConfig("Bearer bad", "sales-dashboard")).rejects.toMatchObject({
      code: "FORBIDDEN",
      statusCode: 403,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns POWERBI_NOT_CONFIGURED when service principal env vars are missing", async () => {
    delete process.env["POWERBI_CLIENT_SECRET"];
    vi.spyOn(portalServer, "verifyReportAccess").mockResolvedValue({
      authorized: true,
      report: SAMPLE_REPORT,
    });

    await expect(getPowerBiEmbedConfig("Bearer ok", "sales-dashboard")).rejects.toMatchObject({
      code: "POWERBI_NOT_CONFIGURED",
      statusCode: 503,
    });
  });

  it("fetches and caches the service principal token and issues a report embed token", async () => {
    const embedUrl = `https://app.powerbi.com/reportEmbed?reportId=${REPORT_ID}&groupId=${WORKSPACE_ID}`;
    const expiration = "2027-01-01T00:00:00Z";
    const fetchMock = vi.fn(async (input: string) => {
      if (input.includes("login.microsoftonline.com")) {
        return new Response(JSON.stringify({ access_token: "sp-token", expires_in: 3600 }), {
          status: 200,
        });
      }
      if (input.endsWith("/GenerateToken")) {
        return new Response(JSON.stringify({ token: "embed-token-1", expiration }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ embedUrl }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(portalServer, "verifyReportAccess").mockResolvedValue({
      authorized: true,
      report: SAMPLE_REPORT,
    });

    const first = await getPowerBiEmbedConfig("Bearer ok", "sales-dashboard");
    const second = await getPowerBiEmbedConfig("Bearer ok", "sales-dashboard");

    expect(first).toEqual({
      reportId: "sales-dashboard",
      powerBiReportId: REPORT_ID,
      embedUrl,
      embedToken: "embed-token-1",
      tokenType: "Embed",
      expiration,
    });
    expect(second.embedToken).toBe("embed-token-1");

    const tokenCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes("login.microsoftonline.com"),
    );
    expect(tokenCalls).toHaveLength(1);
  });

  it("rejects an unexpected upstream embed URL", async () => {
    const fetchMock = vi.fn(async (input: string) => {
      if (input.includes("login.microsoftonline.com")) {
        return new Response(JSON.stringify({ access_token: "sp-token", expires_in: 3600 }), {
          status: 200,
        });
      }
      if (input.endsWith("/GenerateToken")) {
        return new Response(JSON.stringify({ token: "embed-token-1" }), { status: 200 });
      }
      return new Response(JSON.stringify({ embedUrl: "https://untrusted.example/embed" }), {
        status: 200,
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(portalServer, "verifyReportAccess").mockResolvedValue({
      authorized: true,
      report: SAMPLE_REPORT,
    });

    await expect(getPowerBiEmbedConfig("Bearer ok", "sales-dashboard")).rejects.toMatchObject({
      code: "POWERBI_INVALID_RESPONSE",
      statusCode: 502,
    });
  });
});
