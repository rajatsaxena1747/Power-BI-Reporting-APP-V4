import { Check, Copy, KeyRound, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { CheckList } from "@/components/admin/check-list";
import { usePortal } from "@/components/portal-provider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ROLES, type PortalUser, type Role } from "@/lib/portal-data";

export function UsersTab() {
  const p = usePortal();
  const [editing, setEditing] = useState<PortalUser | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [issuedLink, setIssuedLink] = useState<{ email: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const startNew = () =>
    setEditing({
      id: "",
      name: "",
      email: "",
      role: "Report Viewer",
      isActive: true,
      companyIds: p.isSuperAdmin ? [] : p.companies.map((c) => c.id),
      businessUnitIds: [],
      reportIds: [],
    });

  const handleLinkIssued = (email: string, accountPath: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    setCopied(false);
    setIssuedLink({ email, url: `${origin}${accountPath}` });
  };

  const copyIssuedLink = async () => {
    if (!issuedLink) return;
    try {
      await navigator.clipboard.writeText(issuedLink.url);
      setCopied(true);
      toast.success("Account link copied");
    } catch {
      toast.error("Copy the link manually from the box below.");
    }
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {p.isSuperAdmin
            ? "Create invited portal users, issue account links, and manage roles across all companies."
            : "Create and manage users within your assigned companies."}
        </p>
        <Button onClick={startNew}>
          <Plus className="size-4" />
          Add user
        </Button>
      </div>

      {issuedLink ? (
        <Alert className="mb-4 border-primary/30 bg-primary/5">
          <KeyRound className="size-4 text-primary" />
          <div className="flex flex-1 flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <AlertTitle>Account link for {issuedLink.email}</AlertTitle>
              <AlertDescription className="mt-1 space-y-2">
                <p className="text-xs text-muted-foreground">
                  Share this link with the invited user. They must verify their work email to
                  activate their Neon Auth account.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    readOnly
                    value={issuedLink.url}
                    aria-label="Account link"
                    className="h-8 flex-1 bg-background font-mono text-xs"
                    onFocus={(e) => e.target.select()}
                  />
                  <Button type="button" size="sm" variant="outline" onClick={copyIssuedLink}>
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? "Copied" : "Copy link"}
                  </Button>
                </div>
              </AlertDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label="Dismiss setup link"
              onClick={() => setIssuedLink(null)}
            >
              <X className="size-4" />
            </Button>
          </div>
        </Alert>
      ) : null}

      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Companies</TableHead>
              <TableHead>Business units</TableHead>
              <TableHead>Reports</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {p.users.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                  No users found in your scope.
                </TableCell>
              </TableRow>
            ) : (
              p.users.map((u) => {
                const isSelf = u.id === p.currentUser?.id;
                const lockedSuper = !p.isSuperAdmin && u.role === "Super Administrator";
                return (
                  <TableRow key={u.id}>
                    <TableCell>
                      <p className="font-medium">{u.name}</p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="font-normal">
                        {u.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.isActive ? "default" : "outline"} className="font-normal">
                        {u.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {u.companyIds.map((id) => p.companyName(id)).join(", ") || "—"}
                    </TableCell>
                    <TableCell>
                      {u.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") || "—"}
                    </TableCell>
                    <TableCell>
                      {u.reportIds.length ? `${u.reportIds.length} assigned` : "By role"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={lockedSuper || !u.isActive || busyId === u.id}
                        title="Generate account activation or reset link"
                        aria-label={`Generate account link for ${u.name}`}
                        onClick={async () => {
                          setBusyId(u.id);
                          try {
                            const res = await p.generateAccountLink(u.id);
                            handleLinkIssued(u.email, res.accountPath);
                            toast.success(`Account link generated for ${u.name}`);
                          } catch (err) {
                            toast.error(
                              err instanceof Error ? err.message : "Could not generate link",
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        <KeyRound className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={lockedSuper || busyId === u.id}
                        aria-label={`Edit ${u.name}`}
                        onClick={() => setEditing(u)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={isSelf || lockedSuper || busyId === u.id}
                        aria-label={`Deactivate ${u.name}`}
                        onClick={async () => {
                          setBusyId(u.id);
                          try {
                            await p.deleteUser(u.id);
                            toast.success(`${u.name} deactivated`);
                          } catch (err) {
                            toast.error(
                              err instanceof Error ? err.message : "Could not deactivate user",
                            );
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        {busyId === u.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Trash2 className="size-4 text-destructive" />
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      {editing ? (
        <UserDialog
          key={editing.id || "new"}
          initial={editing}
          onClose={() => setEditing(null)}
          onCreated={(email, accountPath) => handleLinkIssued(email, accountPath)}
        />
      ) : null}
    </div>
  );
}

function UserDialog({
  initial,
  onClose,
  onCreated,
}: {
  initial: PortalUser;
  onClose: () => void;
  onCreated: (email: string, accountPath: string) => void;
}) {
  const p = usePortal();
  const [form, setForm] = useState(initial);
  const [submitting, setSubmitting] = useState(false);
  const isNew = !initial.id;
  const set = (patch: Partial<PortalUser>) => setForm((f) => ({ ...f, ...patch }));
  const assignableRoles = p.isSuperAdmin ? ROLES : ROLES.filter((r) => r !== "Super Administrator");
  const units = p.businessUnits.filter((b) => form.companyIds.includes(b.companyId));
  const reports = p.reports.filter((r) => form.companyIds.includes(r.companyId));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();
    if (!name || !email) return;
    if (!p.isSuperAdmin && form.companyIds.length === 0) {
      toast.error("Select at least one company.");
      return;
    }

    const unitIds = new Set(units.map((b) => b.id));
    const reportIds = new Set(reports.map((r) => r.id));
    const filteredUnits = form.businessUnitIds.filter((id) => unitIds.has(id));
    const filteredReports = form.reportIds.filter((id) => reportIds.has(id));

    setSubmitting(true);
    try {
      if (isNew) {
        const res = await p.createUser({
          name,
          email,
          role: form.role,
          companyIds: form.companyIds,
          businessUnitIds: filteredUnits,
          reportIds: filteredReports,
        });
        onCreated(email, res.accountPath);
        toast.success(`${name} created — copy the account link below`);
      } else {
        await p.updateUser({
          id: form.id,
          name,
          role: form.role,
          isActive: form.isActive,
          companyIds: form.companyIds,
          businessUnitIds: filteredUnits,
          reportIds: filteredReports,
        });
        toast.success(`${name} updated`);
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save user");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !submitting && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add portal user" : "Edit user"}</DialogTitle>
          <DialogDescription>
            {isNew
              ? "Create the invited user, generate an account activation link, and assign permissions."
              : "Update role, active status, and company or report permissions."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="u-name">Name</Label>
              <Input
                id="u-name"
                required
                maxLength={100}
                value={form.name}
                onChange={(e) => set({ name: e.target.value })}
                disabled={submitting}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-email">Work email</Label>
              <Input
                id="u-email"
                type="email"
                required
                maxLength={255}
                value={form.email}
                onChange={(e) => set({ email: e.target.value })}
                disabled={!isNew || submitting}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="w-full max-w-xs space-y-1.5">
              <Label htmlFor="u-role">Role</Label>
              <Select
                value={form.role}
                onValueChange={(v) => set({ role: v as Role })}
                disabled={submitting}
              >
                <SelectTrigger id="u-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {assignableRoles.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!isNew ? (
              <label className="mt-5 flex items-center gap-2 text-sm text-foreground">
                <Switch
                  checked={form.isActive}
                  onCheckedChange={(isActive) => set({ isActive })}
                  disabled={submitting || form.id === p.currentUser?.id}
                />
                Account active
              </label>
            ) : null}
          </div>
          <CheckList
            legend="Companies"
            options={p.companies.map((c) => ({ value: c.id, label: c.name }))}
            selected={form.companyIds}
            onChange={(companyIds) => set({ companyIds })}
          />
          <CheckList
            legend="Business units"
            options={units.map((b) => ({
              value: b.id,
              label: `${b.name} · ${p.companyName(b.companyId)}`,
            }))}
            selected={form.businessUnitIds}
            onChange={(businessUnitIds) => set({ businessUnitIds })}
            empty="Choose a company first."
          />
          <CheckList
            legend="Specific reports (optional — leave empty to follow the role)"
            options={reports.map((r) => ({ value: r.id, label: r.name }))}
            selected={form.reportIds}
            onChange={(reportIds) => set({ reportIds })}
            empty="Choose a company first."
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Saving…
                </>
              ) : isNew ? (
                "Create user & account link"
              ) : (
                "Save changes"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
