import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

import type { PortalAuthIdentity } from "@/lib/portal-auth";

export class LocalAuthError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 401, code = "UNAUTHORIZED") {
    super(message);
    this.name = "LocalAuthError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

interface LocalAuthUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  emailVerified: boolean;
  createdAt: string;
}

interface LocalAuthSession {
  tokenHash: string;
  userId: string;
  expiresAt: number;
}

interface LocalAuthResetToken {
  tokenHash: string;
  userId: string;
  expiresAt: number;
}

interface LocalAuthStore {
  users: LocalAuthUser[];
  sessions: LocalAuthSession[];
  resetTokens: LocalAuthResetToken[];
}

export interface LocalAuthSessionUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
}

const STORE_DIR = path.resolve(process.cwd(), ".portal-data");
const STORE_PATH = path.resolve(STORE_DIR, "local-auth-stub.json");
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
export const LOCAL_AUTH_COOKIE_NAME = "portal_local_auth";

const globalStoreKey = "__portalLocalAuthStubStore__";

type GlobalWithStore = typeof globalThis & {
  [globalStoreKey]?: LocalAuthStore;
};

export function isNeonAuthConfiguredOnServer(): boolean {
  return Boolean((process.env["NEON_AUTH_BASE_URL"] ?? "").trim());
}

export function assertLocalAuthEnabled(): void {
  if (isNeonAuthConfiguredOnServer()) {
    throw new LocalAuthError(
      "Local fallback auth is disabled when NEON_AUTH_BASE_URL is configured.",
      403,
      "LOCAL_AUTH_DISABLED",
    );
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function createEmptyStore(): LocalAuthStore {
  return { users: [], sessions: [], resetTokens: [] };
}

function loadStore(): LocalAuthStore {
  const g = globalThis as GlobalWithStore;
  if (g[globalStoreKey]) return g[globalStoreKey];

  if (!process.env["VITEST"] && fs.existsSync(STORE_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, "utf8")) as Partial<LocalAuthStore>;
      const loaded: LocalAuthStore = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        resetTokens: Array.isArray(parsed.resetTokens) ? parsed.resetTokens : [],
      };
      pruneExpired(loaded);
      g[globalStoreKey] = loaded;
      return loaded;
    } catch {
      // Fall through to fresh empty store if corrupted
    }
  }

  const fresh = createEmptyStore();
  g[globalStoreKey] = fresh;
  return fresh;
}

function pruneExpired(store: LocalAuthStore): void {
  const now = Date.now();
  store.sessions = store.sessions.filter((s) => s.expiresAt > now);
  store.resetTokens = store.resetTokens.filter((t) => t.expiresAt > now);
}

function saveStore(store: LocalAuthStore): void {
  const g = globalThis as GlobalWithStore;
  g[globalStoreKey] = store;
  if (process.env["VITEST"]) return;
  try {
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true, mode: 0o700 });
    }
    const tmpPath = path.resolve(STORE_DIR, `local-auth-stub.${process.pid}.tmp`);
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (error) {
    throw new Error("Unable to persist local auth data.", { cause: error });
  }
}

function toSessionUser(user: LocalAuthUser): LocalAuthSessionUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified,
  };
}

function issueSession(store: LocalAuthStore, user: LocalAuthUser): string {
  pruneExpired(store);
  const rawToken = crypto.randomBytes(32).toString("base64url");
  store.sessions.push({
    tokenHash: sha256(rawToken),
    userId: user.id,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  saveStore(store);
  return rawToken;
}

function findSessionUser(
  store: LocalAuthStore,
  rawToken: string | undefined,
): LocalAuthUser | null {
  if (!rawToken) return null;
  pruneExpired(store);
  const targetHash = sha256(rawToken);
  const targetBuf = Buffer.from(targetHash, "hex");
  const session = store.sessions.find((s) => {
    const storedBuf = Buffer.from(s.tokenHash, "hex");
    return storedBuf.length === targetBuf.length && crypto.timingSafeEqual(storedBuf, targetBuf);
  });
  if (!session) return null;
  return store.users.find((u) => u.id === session.userId) ?? null;
}

const signUpSchema = z.object({
  name: z.string().trim().min(1, "Full name is required.").max(100),
  email: z.string().trim().email("Please enter a valid email address.").max(255),
  password: z.string().min(8, "Password must be at least 8 characters long.").max(256),
});

const signInSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(255),
  password: z.string().min(1, "Password is required.").max(256),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required.").max(256),
  newPassword: z.string().min(8, "New password must be at least 8 characters long.").max(256),
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, "Reset token is required."),
  newPassword: z.string().min(8, "Password must be at least 8 characters long.").max(256),
});

export function localAuthSignUp(rawInput: unknown): {
  user: LocalAuthSessionUser;
  token: string;
} {
  assertLocalAuthEnabled();
  const input = signUpSchema.parse(rawInput);
  const email = input.email.toLowerCase();
  const store = loadStore();

  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    throw new LocalAuthError(
      "An account with this email already exists. Please sign in.",
      409,
      "DUPLICATE_EMAIL",
    );
  }

  const user: LocalAuthUser = {
    id: `local_${crypto.randomUUID()}`,
    name: input.name,
    email,
    passwordHash: hashPassword(input.password),
    emailVerified: true,
    createdAt: new Date().toISOString(),
  };
  store.users.push(user);
  const token = issueSession(store, user);
  return { user: toSessionUser(user), token };
}

export function localAuthSignIn(rawInput: unknown): {
  user: LocalAuthSessionUser;
  token: string;
} {
  assertLocalAuthEnabled();
  const input = signInSchema.parse(rawInput);
  const email = input.email.toLowerCase();
  const store = loadStore();
  const user = store.users.find((u) => u.email.toLowerCase() === email);

  if (!user || !verifyPassword(input.password, user.passwordHash)) {
    throw new LocalAuthError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
  }

  const token = issueSession(store, user);
  return { user: toSessionUser(user), token };
}

export function localAuthSignOut(rawToken: string | undefined): void {
  assertLocalAuthEnabled();
  if (!rawToken) return;
  const store = loadStore();
  const targetHash = sha256(rawToken);
  store.sessions = store.sessions.filter((s) => s.tokenHash !== targetHash);
  saveStore(store);
}

export function localAuthGetSession(rawToken: string | undefined): {
  session: { id: string };
  user: LocalAuthSessionUser;
  token: string;
} | null {
  assertLocalAuthEnabled();
  if (!rawToken) return null;
  const store = loadStore();
  const user = findSessionUser(store, rawToken);
  if (!user) return null;
  return {
    session: { id: sha256(rawToken).slice(0, 16) },
    user: toSessionUser(user),
    token: rawToken,
  };
}

export function localAuthChangePassword(rawToken: string | undefined, rawInput: unknown): void {
  assertLocalAuthEnabled();
  const store = loadStore();
  const user = findSessionUser(store, rawToken);
  if (!user) {
    throw new LocalAuthError("Authentication required.", 401, "UNAUTHORIZED");
  }
  const input = changePasswordSchema.parse(rawInput);
  if (!verifyPassword(input.currentPassword, user.passwordHash)) {
    throw new LocalAuthError("Current password is incorrect.", 400, "INVALID_PASSWORD");
  }
  user.passwordHash = hashPassword(input.newPassword);
  saveStore(store);
}

export function localAuthRequestPasswordReset(emailRaw: string): void {
  assertLocalAuthEnabled();
  const email = z.string().trim().email().parse(emailRaw).toLowerCase();
  const store = loadStore();
  pruneExpired(store);
  const user = store.users.find((u) => u.email.toLowerCase() === email);
  if (!user) return;
  const rawToken = crypto.randomBytes(32).toString("base64url");
  store.resetTokens.push({
    tokenHash: sha256(rawToken),
    userId: user.id,
    expiresAt: Date.now() + RESET_TTL_MS,
  });
  saveStore(store);
}

export function localAuthResetPassword(rawInput: unknown): void {
  assertLocalAuthEnabled();
  const input = resetPasswordSchema.parse(rawInput);
  const store = loadStore();
  pruneExpired(store);
  const targetHash = sha256(input.token);
  const targetBuf = Buffer.from(targetHash, "hex");
  const idx = store.resetTokens.findIndex((t) => {
    const storedBuf = Buffer.from(t.tokenHash, "hex");
    return storedBuf.length === targetBuf.length && crypto.timingSafeEqual(storedBuf, targetBuf);
  });
  if (idx === -1) {
    throw new LocalAuthError(
      "Password reset link is invalid or expired.",
      400,
      "INVALID_RESET_TOKEN",
    );
  }
  const entry = store.resetTokens[idx]!;
  const user = store.users.find((u) => u.id === entry.userId);
  if (!user) {
    throw new LocalAuthError(
      "Password reset link is invalid or expired.",
      400,
      "INVALID_RESET_TOKEN",
    );
  }
  user.passwordHash = hashPassword(input.newPassword);
  store.resetTokens.splice(idx, 1);
  store.sessions = store.sessions.filter((s) => s.userId !== user.id);
  saveStore(store);
}

export function verifyLocalAuthToken(token: string): PortalAuthIdentity {
  const store = loadStore();
  const user = findSessionUser(store, token);
  if (!user) {
    throw new LocalAuthError("Your session is invalid or has expired.", 401, "INVALID_TOKEN");
  }
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerified,
  };
}
