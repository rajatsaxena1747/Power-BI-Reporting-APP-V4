import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, BarChart3, Eye, EyeOff, Loader2, Lock, Mail, User } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";

import { usePortal } from "@/components/portal-provider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pageHead } from "@/lib/head";
import { ADMIN_ROLES, sanitizeRedirectPath } from "@/lib/portal-data";
import { getNeonAuthClient } from "@/lib/neon-auth";

const loginSearchSchema = z.object({
  redirect: z.string().optional(),
  reset: z.string().optional(),
  activate: z.string().email().optional(),
});

export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  head: () => pageHead("Sign in", "Sign in to access your Power BI reports."),
  component: LoginPage,
});

function LoginPage() {
  const p = usePortal();
  const navigate = useNavigate();
  const { redirect, reset, activate } = Route.useSearch();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<"sign-in" | "sign-up" | "verify">(
    activate ? "sign-up" : "sign-in",
  );
  const [verificationCode, setVerificationCode] = useState("");

  const safeTarget = sanitizeRedirectPath(redirect);

  useEffect(() => {
    if (activate) {
      setEmail(activate);
      setMode("sign-up");
    }
  }, [activate]);

  const finishAccountSetup = async () => {
    if (p.needsInitialSetup) {
      const result = await p.claimInitialSuperAdmin(name.trim());
      if (!result.ok) throw new Error(result.error);
      void navigate({ to: safeTarget as "/", replace: true });
      return;
    }

    const result = await p.signIn(email.trim(), password);
    if (!result.ok) throw new Error(result.error);
    void navigate({ to: safeTarget as "/", replace: true });
  };

  const onSignUpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      setError("Please enter your full name.");
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Please enter a valid work email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await getNeonAuthClient().signUp.email({
        name: trimmedName,
        email: trimmedEmail,
        password,
      });
      if (result.error) {
        setError(result.error.message ?? "Unable to create your Neon account.");
        return;
      }
      if (!result.data?.user.emailVerified) {
        setMode("verify");
        setNotice(
          "Enter the verification code sent to your email to activate your portal account.",
        );
        return;
      }
      await finishAccountSetup();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create your Neon account.");
    } finally {
      setSubmitting(false);
    }
  };

  const onVerifyEmail = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const result = await getNeonAuthClient().emailOtp.verifyEmail({
        email: email.trim(),
        otp: verificationCode.trim(),
      });
      if (result.error) {
        setError(result.error.message ?? "Unable to verify your email address.");
        return;
      }
      await finishAccountSetup();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to verify your email address.");
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (p.authStatus === "authenticated" && p.currentUser) {
      const target =
        safeTarget.startsWith("/admin") && !ADMIN_ROLES.includes(p.currentUser.role)
          ? "/"
          : safeTarget;
      void navigate({ to: target as "/", replace: true });
    }
  }, [p.authStatus, p.currentUser, safeTarget, navigate]);

  const onSignInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Please enter a valid work email address.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await p.signIn(trimmedEmail, password);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const target =
        safeTarget.startsWith("/admin") && !ADMIN_ROLES.includes(result.user.role)
          ? "/"
          : safeTarget;
      void navigate({ to: target as "/", replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = error ?? (mode === "sign-in" ? p.deniedMessage : null);

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-muted/30 px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-md rounded-2xl border bg-card p-5 shadow-(--shadow-card) sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <BarChart3 className="size-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              Enterprise Reporting Portal
            </h1>
            <p className="text-xs text-muted-foreground">
              Brindavan Beverages Pvt Ltd. · Power BI Access
            </p>
          </div>
        </div>

        {p.authStatus === "loading" ? (
          <div className="mt-8 flex items-center justify-center gap-2.5 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            Checking session…
          </div>
        ) : mode === "verify" ? (
          <>
            <div className="mt-6">
              <h2 className="text-xl font-semibold text-foreground">Verify your email</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Enter the verification code sent to {email}.
              </p>
            </div>

            {notice ? (
              <Alert className="mt-5">
                <AlertTitle>Check your inbox</AlertTitle>
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            ) : null}
            {displayError ? (
              <Alert variant="destructive" className="mt-5" role="alert">
                <AlertCircle className="size-4" />
                <AlertTitle>Verification failed</AlertTitle>
                <AlertDescription>{displayError}</AlertDescription>
              </Alert>
            ) : null}

            <form onSubmit={onVerifyEmail} className="mt-6 space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="verification-code">Verification code</Label>
                <Input
                  id="verification-code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  required
                  className="h-11 text-base sm:h-10 sm:text-sm"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value)}
                  disabled={submitting}
                />
              </div>
              <Button type="submit" className="h-11 w-full sm:h-10" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Verifying…
                  </>
                ) : (
                  "Verify email"
                )}
              </Button>
            </form>
            <p className="mt-6 border-t pt-4 text-center text-xs text-muted-foreground">
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={() => {
                  setMode("sign-in");
                  setNotice(null);
                  setError(null);
                }}
              >
                Back to sign in
              </button>
            </p>
          </>
        ) : p.needsInitialSetup || mode === "sign-up" ? (
          <>
            <div className="mt-6">
              <h2 className="text-xl font-semibold text-foreground">
                {p.needsInitialSetup
                  ? "Initial administrator setup"
                  : "Activate your portal account"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {p.needsInitialSetup
                  ? "Create the first Super Administrator account to unlock and manage this portal."
                  : "Use the work email address provisioned by your portal administrator. Email verification is required."}
              </p>
            </div>

            {notice ? (
              <Alert className="mt-5">
                <AlertTitle>Check your inbox</AlertTitle>
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            ) : null}
            {displayError ? (
              <Alert variant="destructive" className="mt-5" role="alert">
                <AlertCircle className="size-4" />
                <AlertTitle>Setup failed</AlertTitle>
                <AlertDescription>{displayError}</AlertDescription>
              </Alert>
            ) : null}

            <form onSubmit={onSignUpSubmit} className="mt-6 space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="setup-name">Full name</Label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="setup-name"
                    type="text"
                    autoComplete="name"
                    required
                    placeholder="Your full name"
                    className="h-11 pl-9 text-base sm:h-10 sm:text-sm"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setup-email">Work email address</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="setup-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="admin@company.com"
                    className="h-11 pl-9 text-base sm:h-10 sm:text-sm"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setup-password">Password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="setup-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    className="h-11 pl-9 pr-12 text-base sm:h-10 sm:text-sm"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setup-confirm">Confirm password</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="setup-confirm"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="Re-enter your password"
                    className="h-11 pl-9 text-base sm:h-10 sm:text-sm"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>

              <Button type="submit" className="h-11 w-full sm:h-10" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Creating account…
                  </>
                ) : p.needsInitialSetup ? (
                  "Create Super Administrator"
                ) : (
                  "Create account"
                )}
              </Button>
            </form>

            <p className="mt-6 border-t pt-4 text-center text-xs text-muted-foreground">
              {p.needsInitialSetup ? (
                "This one-time setup locks automatically once the first administrator is created."
              ) : (
                <button
                  type="button"
                  className="font-medium text-primary hover:underline"
                  onClick={() => {
                    setMode("sign-in");
                    setNotice(null);
                    setError(null);
                  }}
                >
                  Already activated? Sign in
                </button>
              )}
            </p>
          </>
        ) : (
          <>
            <div className="mt-6">
              <h2 className="text-xl font-semibold text-foreground">Sign in to your account</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Enter your registered work email and password to continue.
              </p>
            </div>

            {reset === "success" && !displayError ? (
              <Alert className="mt-5 border-emerald-600/30 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                <AlertTitle>Password updated</AlertTitle>
                <AlertDescription>
                  Your password has been updated. Sign in with your new password.
                </AlertDescription>
              </Alert>
            ) : null}

            {displayError ? (
              <Alert variant="destructive" className="mt-5" role="alert">
                <AlertCircle className="size-4" />
                <AlertTitle>Sign-in denied</AlertTitle>
                <AlertDescription>{displayError}</AlertDescription>
              </Alert>
            ) : null}

            <form onSubmit={onSignInSubmit} className="mt-6 space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email address</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="name@company.com"
                    className="h-11 pl-9 text-base sm:h-10 sm:text-sm"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="login-password">Password</Label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    placeholder="Enter your password"
                    className="h-11 pl-9 pr-12 text-base sm:h-10 sm:text-sm"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <Button type="submit" className="h-11 w-full sm:h-10" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Signing in…
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>

            <p className="mt-6 border-t pt-4 text-center text-xs text-muted-foreground">
              Access is invite-only.{" "}
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={() => {
                  setMode("sign-up");
                  setNotice(null);
                  setError(null);
                }}
              >
                Activate an invited account
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
