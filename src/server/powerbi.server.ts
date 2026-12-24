import { isGuid, isValidPowerBiEmbedUrl, type PowerBiEmbedConfig } from "@/lib/portal-data";
import { PortalAuthError, verifyReportAccess } from "./portal.server";

interface PowerBiServiceConfig {
  tenantId: string;
  clientId: string;
  clientSecret: string;
}

interface CachedAccessToken {
  cacheKey: string;
  accessToken: string;
  expiresAtMs: number;
}

interface TokenResponseBody {
  access_token?: unknown;
  expires_in?: unknown;
  error?: unknown;
  error_description?: unknown;
}

interface PowerBiReportMetadataBody {
  embedUrl?: unknown;
  datasetId?: unknown;
}

interface PowerBiGenerateTokenBody {
  token?: unknown;
  expiration?: unknown;
}

const POWERBI_SCOPE = "https://analysis.windows.net/powerbi/api/.default";
const TOKEN_REFRESH_BUFFER_MS = 60_000;
const REQUEST_TIMEOUT_MS = 15_000;
const TENANT_DOMAIN_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

let cachedServiceToken: CachedAccessToken | null = null;

function readPowerBiConfig(): PowerBiServiceConfig | null {
  const tenantId = (process.env["POWERBI_TENANT_ID"] ?? "").trim();
  const clientId = (process.env["POWERBI_CLIENT_ID"] ?? "").trim();
  const clientSecret = (process.env["POWERBI_CLIENT_SECRET"] ?? "").trim();
  if (!tenantId || !clientId || !clientSecret) {
    return null;
  }
  return { tenantId, clientId, clientSecret };
}

export function isPowerBiConfigured(): boolean {
  return readPowerBiConfig() !== null;
}

export function resetPowerBiTokenCacheForTests(): void {
  cachedServiceToken = null;
}

function assertValidTenantAndClient(config: PowerBiServiceConfig): void {
  if (!isGuid(config.tenantId) && !TENANT_DOMAIN_PATTERN.test(config.tenantId)) {
    throw new PortalAuthError(
      "POWERBI_TENANT_ID must be a valid Microsoft Entra tenant GUID or domain.",
      500,
      "POWERBI_CONFIG_INVALID",
    );
  }
  if (!isGuid(config.clientId)) {
    throw new PortalAuthError(
      "POWERBI_CLIENT_ID must be a valid Microsoft Entra application GUID.",
      500,
      "POWERBI_CONFIG_INVALID",
    );
  }
}

async function getServicePrincipalAccessToken(config: PowerBiServiceConfig): Promise<string> {
  const cacheKey = `${config.tenantId}:${config.clientId}`;
  const now = Date.now();
  if (
    cachedServiceToken &&
    cachedServiceToken.cacheKey === cacheKey &&
    cachedServiceToken.expiresAtMs - now > TOKEN_REFRESH_BUFFER_MS
  ) {
    return cachedServiceToken.accessToken;
  }

  const tokenEndpoint = `https://login.microsoftonline.com/${encodeURIComponent(config.tenantId)}/oauth2/v2.0/token`;
  const form = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: config.clientId,
    client_secret: config.clientSecret,
    scope: POWERBI_SCOPE,
  });

  let response: Response;
  try {
    response = await fetch(tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    console.error("[powerbi] Entra ID token request failed:", err);
    throw new PortalAuthError(
      "Could not reach Microsoft Entra ID to authenticate the Power BI service principal.",
      502,
      "POWERBI_UPSTREAM_ERROR",
    );
  }

  let body: TokenResponseBody = {};
  try {
    body = (await response.json()) as TokenResponseBody;
  } catch {
    // Keep empty object for safe generic error below.
  }

  if (!response.ok || typeof body.access_token !== "string" || !body.access_token) {
    const errorCode = typeof body.error === "string" ? body.error : `HTTP ${response.status}`;
    console.error(`[powerbi] Entra ID returned error code: ${errorCode}`);
    throw new PortalAuthError(
      "Microsoft Entra ID rejected the Power BI service principal credentials. Verify POWERBI_TENANT_ID, POWERBI_CLIENT_ID, and POWERBI_CLIENT_SECRET.",
      502,
      "POWERBI_AUTH_FAILED",
    );
  }

  const expiresInSec =
    typeof body.expires_in === "number" && Number.isFinite(body.expires_in) && body.expires_in > 0
      ? body.expires_in
      : 3600;

  cachedServiceToken = {
    cacheKey,
    accessToken: body.access_token,
    expiresAtMs: now + expiresInSec * 1000,
  };

  return body.access_token;
}

async function fetchReportEmbedMetadata(
  accessToken: string,
  workspaceId: string,
  powerBiReportId: string,
): Promise<{ embedUrl: string }> {
  const endpoint = `https://api.powerbi.com/v1.0/myorg/groups/${encodeURIComponent(workspaceId)}/reports/${encodeURIComponent(powerBiReportId)}`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    console.error("[powerbi] Report metadata request failed:", err);
    throw new PortalAuthError(
      "Could not reach Power BI to retrieve report details.",
      502,
      "POWERBI_UPSTREAM_ERROR",
    );
  }

  if (!response.ok) {
    console.error(`[powerbi] Report metadata failed with HTTP ${response.status}`);
    if (response.status === 401 || response.status === 403) {
      throw new PortalAuthError(
        "The Power BI service principal does not have access to this workspace or report.",
        403,
        "POWERBI_FORBIDDEN",
      );
    }
    if (response.status === 404) {
      throw new PortalAuthError(
        "The configured Power BI workspace or report ID was not found.",
        404,
        "POWERBI_REPORT_NOT_FOUND",
      );
    }
    throw new PortalAuthError(
      "Power BI could not load metadata for this report.",
      502,
      "POWERBI_UPSTREAM_ERROR",
    );
  }

  const body = (await response.json()) as PowerBiReportMetadataBody;
  if (typeof body.embedUrl !== "string" || !isValidPowerBiEmbedUrl(body.embedUrl)) {
    throw new PortalAuthError(
      "Power BI returned an unexpected embed URL for this report.",
      502,
      "POWERBI_INVALID_RESPONSE",
    );
  }

  return { embedUrl: body.embedUrl };
}

async function generateReportEmbedToken(
  accessToken: string,
  workspaceId: string,
  powerBiReportId: string,
): Promise<{ token: string; expiration: string }> {
  const endpoint = `https://api.powerbi.com/v1.0/myorg/groups/${encodeURIComponent(workspaceId)}/reports/${encodeURIComponent(powerBiReportId)}/GenerateToken`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        accessLevel: "View",
        allowSaveAs: false,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    console.error("[powerbi] GenerateToken request failed:", err);
    throw new PortalAuthError(
      "Could not reach Power BI to issue an embed token.",
      502,
      "POWERBI_UPSTREAM_ERROR",
    );
  }

  if (!response.ok) {
    console.error(`[powerbi] GenerateToken failed with HTTP ${response.status}`);
    if (response.status === 401 || response.status === 403) {
      throw new PortalAuthError(
        "Power BI denied embed token generation. Confirm the service principal is enabled in the tenant admin portal and has workspace access.",
        403,
        "POWERBI_TOKEN_DENIED",
      );
    }
    throw new PortalAuthError(
      "Power BI could not generate an embed token for this report.",
      502,
      "POWERBI_UPSTREAM_ERROR",
    );
  }

  const body = (await response.json()) as PowerBiGenerateTokenBody;
  if (typeof body.token !== "string" || !body.token) {
    throw new PortalAuthError(
      "Power BI returned an empty embed token.",
      502,
      "POWERBI_INVALID_RESPONSE",
    );
  }

  const expiration =
    typeof body.expiration === "string" && Number.isFinite(Date.parse(body.expiration))
      ? body.expiration
      : new Date(Date.now() + 55 * 60 * 1000).toISOString();

  return { token: body.token, expiration };
}

/**
 * Verifies the caller's portal access to the requested report, authenticates to Microsoft Entra ID
 * as the configured service principal ("app owns data"), and returns a short-lived view-only
 * Power BI embed token scoped exclusively to that report.
 */
export async function getPowerBiEmbedConfig(
  authHeader: string | undefined,
  reportId: string,
): Promise<PowerBiEmbedConfig> {
  const access = await verifyReportAccess(authHeader, reportId);
  if (!access.authorized || !access.report) {
    throw new PortalAuthError("You do not have permission to open this report.", 403, "FORBIDDEN");
  }

  const workspaceId = access.report.workspaceId.trim();
  const powerBiReportId = access.report.powerBiReportId.trim();
  if (!workspaceId || !powerBiReportId) {
    throw new PortalAuthError(
      "Workspace ID and Report ID are not configured for this report.",
      400,
      "POWERBI_IDS_MISSING",
    );
  }

  if (!isGuid(workspaceId) || !isGuid(powerBiReportId)) {
    throw new PortalAuthError(
      "The configured Workspace ID or Power BI Report ID is not a valid GUID.",
      400,
      "POWERBI_IDS_INVALID",
    );
  }

  const config = readPowerBiConfig();
  if (!config) {
    throw new PortalAuthError(
      "Power BI service principal credentials are not configured on the server yet.",
      503,
      "POWERBI_NOT_CONFIGURED",
    );
  }

  assertValidTenantAndClient(config);

  const serviceToken = await getServicePrincipalAccessToken(config);
  const [{ embedUrl }, { token, expiration }] = await Promise.all([
    fetchReportEmbedMetadata(serviceToken, workspaceId, powerBiReportId),
    generateReportEmbedToken(serviceToken, workspaceId, powerBiReportId),
  ]);

  return {
    reportId: access.report.id,
    powerBiReportId,
    embedUrl,
    embedToken: token,
    tokenType: "Embed",
    expiration,
  };
}
