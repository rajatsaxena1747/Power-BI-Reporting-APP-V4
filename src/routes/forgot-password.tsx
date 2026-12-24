import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, BarChart3, CheckCircle2, Loader2, Mail } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pageHead } from "@/lib/head";
import { getNeonAuthClient } from "@/lib/neon-auth";

const forgotPasswordSearchSchema = z.object({ email: z.string().email().optional() });

export const Route = createFileRoute("/forgot-password")({
  validateSearch: forgotPasswordSearchSchema,
  head: () =>
    pageHead("Forgot password", "Request a password recovery link for your portal account."),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { email: invitedEmail } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (invitedEmail) setEmail(invitedEmail);
  }, [invitedEmail]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: authError } = await getNeonAuthClient().requestPasswordReset({
        email: trimmed,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (authError) throw new Error(authError.message);
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request a password reset.");
    } finally {
      setSubmitting(false);
    }
  };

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
            <p className="text-xs text-muted-foreground">Password recovery</p>
          </div>
        </div>

        <div className="mt-6">
          <h2 className="text-xl font-semibold text-foreground">Reset your password</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Enter your registered email address to request a password recovery link.
          </p>
        </div>

        {error ? (
          <Alert variant="destructive" className="mt-5" role="alert">
            <AlertCircle className="size-4" />
            <AlertTitle>Unable to submit</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {submitted ? (
          <Alert className="mt-5 border-emerald-600/30 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            <CheckCircle2 className="size-4" />
            <AlertTitle>Request recorded</AlertTitle>
            <AlertDescription>
              If an account exists for that email address, Neon Auth will send a password reset
              email. Check your inbox and follow the instructions.
            </AlertDescription>
          </Alert>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="forgot-email">Email address</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="forgot-email"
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

            <Button type="submit" className="h-11 w-full sm:h-10" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Submitting request…
                </>
              ) : (
                "Request password reset"
              )}
            </Button>
          </form>
        )}

        <div className="mt-6 border-t pt-4">
          <Button asChild variant="ghost" size="sm" className="w-full">
            <Link to="/login">
              <ArrowLeft className="size-4" />
              Back to Sign In
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
