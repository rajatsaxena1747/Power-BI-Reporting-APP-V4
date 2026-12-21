import { createAuthClient, type ReactBetterAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

import {
  localAuthChangePasswordFn,
  localAuthGetSessionFn,
  localAuthRequestPasswordResetFn,
  localAuthResetPasswordFn,
  localAuthSignInFn,
  localAuthSignOutFn,
  localAuthSignUpFn,
} from "@/lib/portal.functions";

let client: ReactBetterAuthClient | null = null;
let clientAuthUrl: string | null = null;
let runtimeNeonAuthUrl: string | null = null;
let localToken: string | null = null;

function resolveNeonAuthUrl(): string {
  if (runtimeNeonAuthUrl !== null) return runtimeNeonAuthUrl;
  return (import.meta.env.VITE_NEON_AUTH_URL ?? "").trim().replace(/\/+$/, "");
}

export function configureNeonAuthUrl(url: string): void {
  const normalized = url.trim().replace(/\/+$/, "");
  runtimeNeonAuthUrl = normalized;
  if (client && clientAuthUrl !== normalized) {
    client = null;
    clientAuthUrl = null;
  }
}

function createLocalFallbackAuthClient(): ReactBetterAuthClient {
  const adapter = {
    async getSession() {
      const res = await localAuthGetSessionFn();
      if (!res.ok) return { data: null, error: { message: res.error } };
      if (!res.data) {
        localToken = null;
        return { data: null, error: null };
      }
      localToken = res.data.token;
      return {
        data: { session: res.data.session, user: res.data.user },
        error: null,
      };
    },
    async token() {
      if (localToken) {
        return { data: { token: localToken }, error: null };
      }
      const res = await localAuthGetSessionFn();
      if (!res.ok) return { data: null, error: { message: res.error } };
      if (!res.data) return { data: null, error: null };
      localToken = res.data.token;
      return { data: { token: res.data.token }, error: null };
    },
    signIn: {
      async email(input: { email: string; password: string }) {
        const res = await localAuthSignInFn({ data: input });
        if (!res.ok) return { data: null, error: { message: res.error } };
        localToken = res.data.token;
        return { data: { user: res.data.user, token: res.data.token }, error: null };
      },
    },
    signUp: {
      async email(input: { name: string; email: string; password: string }) {
        const res = await localAuthSignUpFn({ data: input });
        if (!res.ok) return { data: null, error: { message: res.error } };
        localToken = res.data.token;
        return { data: { user: res.data.user, token: res.data.token }, error: null };
      },
    },
    async signOut() {
      const headers = localToken ? { Authorization: `Bearer ${localToken}` } : undefined;
      localToken = null;
      const res = await localAuthSignOutFn(headers ? { headers } : undefined);
      if (!res.ok) return { error: { message: res.error } };
      return { error: null };
    },
    async changePassword(input: { currentPassword: string; newPassword: string }) {
      const headers = localToken ? { Authorization: `Bearer ${localToken}` } : undefined;
      const res = await localAuthChangePasswordFn({
        data: input,
        ...(headers ? { headers } : {}),
      });
      if (!res.ok) return { error: { message: res.error } };
      return { error: null };
    },
    async requestPasswordReset(input: { email: string; redirectTo?: string }) {
      const res = await localAuthRequestPasswordResetFn({ data: { email: input.email } });
      if (!res.ok) return { error: { message: res.error } };
      return { error: null };
    },
    async resetPassword(input: { token: string; newPassword: string }) {
      const res = await localAuthResetPasswordFn({ data: input });
      if (!res.ok) return { error: { message: res.error } };
      return { error: null };
    },
    emailOtp: {
      async verifyEmail(_input: { email: string; otp: string }) {
        return { error: null };
      },
    },
  };
  return adapter as unknown as ReactBetterAuthClient;
}

export function getNeonAuthClient(): ReactBetterAuthClient {
  const authUrl = resolveNeonAuthUrl();
  if (!client || clientAuthUrl !== authUrl) {
    clientAuthUrl = authUrl;
    if (authUrl) {
      client = createAuthClient(authUrl, {
        adapter: BetterAuthReactAdapter({
          fetchOptions: { credentials: "include" },
        }),
      });
    } else {
      client = createLocalFallbackAuthClient();
    }
  }
  return client;
}
