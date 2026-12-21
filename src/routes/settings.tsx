import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, CircleDashed, KeyRound, Loader2, LogOut, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { pageHead } from "@/lib/head";
import { ALL_BUSINESS_UNITS } from "@/lib/portal-data";

export const Route = createFileRoute("/settings")({
  head: () => pageHead("Settings", "Your portal preferences and account details."),
  component: SettingsPage,
});

function SettingsPage() {
  const p = usePortal();
  const navigate = useNavigate();
  const units = p.businessUnits.filter((b) => b.companyId === p.selectedCompanyId);
  const allowAllUnits =
    p.isSuperAdmin || (p.currentUser?.businessUnitIds.length ?? 0) === 0 || units.length > 1;

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const handleSignOut = async () => {
    try {
      await p.signOut();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not complete sign out.");
    }
    void navigate({ to: "/login", replace: true });
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New passwords do not match.");
      return;
    }

    setChangingPassword(true);
    try {
      await p.changeOwnPassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Your portal preferences and account details." />

      <section className="rounded-lg border bg-card p-5 shadow-(--shadow-card)">
        <h2 className="text-base font-semibold text-foreground">Working context</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The company and business unit used across the portal.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="settings-company">Company</Label>
            <Select
              value={p.selectedCompanyId}
              onValueChange={p.selectCompany}
              disabled={p.companies.length === 0}
            >
              <SelectTrigger id="settings-company">
                <SelectValue placeholder="No company assigned" />
              </SelectTrigger>
              <SelectContent>
                {p.companies.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="settings-bu">Business unit</Label>
            <Select
              value={p.selectedBusinessUnitId}
              onValueChange={p.selectBusinessUnit}
              disabled={units.length === 0 && !allowAllUnits}
            >
              <SelectTrigger id="settings-bu">
                <SelectValue placeholder="Select business unit" />
              </SelectTrigger>
              <SelectContent>
                {allowAllUnits ? (
                  <SelectItem value={ALL_BUSINESS_UNITS}>All business units</SelectItem>
                ) : null}
                {units.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      <section className="mt-4 rounded-lg border bg-card p-5 shadow-(--shadow-card)">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">Account</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Authenticated account and role assigned by your administrator.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void handleSignOut()}>
            <LogOut className="size-4" />
            Sign out
          </Button>
        </div>

        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Name</dt>
            <dd className="font-medium text-foreground">{p.currentUserName}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Email</dt>
            <dd className="font-medium text-foreground">{p.currentUserEmail}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Assigned role</dt>
            <dd className="mt-0.5">
              <Badge variant="secondary" className="font-normal">
                {p.currentRole}
              </Badge>
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Company scope</dt>
            <dd className="font-medium text-foreground">
              {p.isSuperAdmin
                ? "All companies"
                : p.companies.map((c) => c.name).join(", ") || "None assigned"}
            </dd>
          </div>
        </dl>

        {p.isAdmin ? (
          <div className="mt-4 border-t pt-4">
            <Button asChild variant="outline" size="sm">
              <Link to="/admin">
                <ShieldCheck className="size-4" />
                Open Administration
              </Link>
            </Button>
          </div>
        ) : null}
      </section>

      <section className="mt-4 rounded-lg border bg-card p-5 shadow-(--shadow-card)">
        <h2 className="text-base font-semibold text-foreground">Change password</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Update your password for this reporting portal account.
        </p>
        <form onSubmit={handlePasswordChange} className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="pw-current">Current password</Label>
            <Input
              id="pw-current"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={changingPassword}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pw-new">New password</Label>
            <Input
              id="pw-new"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={changingPassword}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pw-confirm">Confirm new password</Label>
            <Input
              id="pw-confirm"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={changingPassword}
              required
            />
          </div>
          <div className="sm:col-span-3">
            <Button type="submit" size="sm" disabled={changingPassword}>
              {changingPassword ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Updating…
                </>
              ) : (
                <>
                  <KeyRound className="size-4" />
                  Update password
                </>
              )}
            </Button>
          </div>
        </form>
      </section>

      <section className="mt-4 rounded-lg border bg-card p-5 shadow-(--shadow-card)">
        <h2 className="text-base font-semibold text-foreground">Security &amp; services</h2>
        <ul className="mt-3 divide-y">
          <li className="flex items-center justify-between gap-3 py-3">
            <span className="flex min-w-0 items-center gap-2 text-sm text-foreground">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
              <span className="truncate">Portal Authentication &amp; Role Verification</span>
            </span>
            <Badge variant="secondary" className="shrink-0 font-normal">
              Active
            </Badge>
          </li>
          <li className="flex items-center justify-between gap-3 py-3">
            <span className="flex min-w-0 items-center gap-2 text-sm text-foreground">
              <CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
              <span className="truncate">Company, business unit and user permissions</span>
            </span>
            <Badge variant="secondary" className="shrink-0 font-normal">
              Enforced
            </Badge>
          </li>
          <li className="flex items-center justify-between gap-3 py-3">
            <span className="flex min-w-0 items-center gap-2 text-sm text-foreground">
              <CircleDashed className="size-4 shrink-0 text-muted-foreground" />
              <span className="truncate">Power BI Embedded App-Owns-Data Token Service</span>
            </span>
            <Badge variant="outline" className="shrink-0 font-normal">
              Ready for workspace IDs
            </Badge>
          </li>
        </ul>
      </section>
    </div>
  );
}
