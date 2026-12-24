import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { CheckList } from "@/components/admin/check-list";
import { usePortal } from "@/components/portal-provider";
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
import { Textarea } from "@/components/ui/textarea";
import { REPORT_ICON_OPTIONS, reportIcon } from "@/lib/category-icons";
import { isGuid, parsePublicEmbedUrl, ROLES, type Report } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

export function ReportsTab() {
  const p = usePortal();
  const [editing, setEditing] = useState<Report | null>(null);

  const startNew = () =>
    setEditing({
      id: "",
      name: "",
      description: "",
      categoryId: p.categories[0]?.id ?? "",
      companyId: p.selectedCompanyId,
      businessUnitIds: [],
      icon: "",
      workspaceId: "",
      powerBiReportId: "",
      publicEmbedUrl: "",
      active: true,
      visibleRoles: [...ROLES],
      addedAt: "",
    });

  const handleToggleActive = (r: Report, active: boolean) => {
    void p.saveReport({ ...r, active }).catch((err) => {
      toast.error(err instanceof Error ? err.message : "Could not update report");
    });
  };

  const handleDelete = (r: Report) => {
    void p
      .deleteReport(r.id)
      .then(() => toast.success(`${r.name} deleted`))
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Could not delete report");
      });
  };

  const configLabel = (r: Report) =>
    r.workspaceId && r.powerBiReportId
      ? "IDs set"
      : r.publicEmbedUrl
        ? "Public link"
        : "Not configured";

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
        <p className="text-sm tabular-nums text-muted-foreground">
          {p.reports.length} reports in your authorized scope.
        </p>
        <Button onClick={startNew} className="h-11 w-full sm:h-9 sm:w-auto">
          <Plus className="size-4" />
          Add report
        </Button>
      </div>

      {/* Mobile card list */}
      <div className="space-y-3 md:hidden">
        {p.reports.map((r) => {
          const Icon = reportIcon(r);
          const units = r.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") || "—";
          return (
            <article key={r.id} className="rounded-xl border bg-card p-3.5 shadow-(--shadow-card)">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="size-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-foreground">{r.name}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {p.categoryName(r.categoryId)} · {p.companyName(r.companyId)}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground/80">
                    {units} ·{" "}
                    <span
                      className={cn(
                        r.workspaceId && r.powerBiReportId
                          ? "font-medium text-primary"
                          : "text-muted-foreground",
                      )}
                    >
                      {configLabel(r)}
                    </span>
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5">
                <label className="flex min-h-[36px] items-center gap-2 text-xs font-medium text-foreground">
                  <Switch
                    checked={r.active}
                    aria-label={`${r.name} active`}
                    onCheckedChange={(active) => handleToggleActive(r, active)}
                  />
                  {r.active ? "Active" : "Hidden"}
                </label>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 px-3"
                    aria-label={`Edit ${r.name}`}
                    onClick={() => setEditing(r)}
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-9"
                    aria-label={`Delete ${r.name}`}
                    onClick={() => handleDelete(r)}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Report</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Business units</TableHead>
              <TableHead>Power BI</TableHead>
              <TableHead>Active</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {p.reports.map((r) => {
              const Icon = reportIcon(r);
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">
                    <span className="inline-flex items-center gap-2">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                        <Icon className="size-3.5" />
                      </span>
                      {r.name}
                    </span>
                  </TableCell>
                  <TableCell>{p.categoryName(r.categoryId)}</TableCell>
                  <TableCell>{p.companyName(r.companyId)}</TableCell>
                  <TableCell>
                    {r.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") || "—"}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        r.workspaceId && r.powerBiReportId
                          ? "default"
                          : r.publicEmbedUrl
                            ? "secondary"
                            : "outline"
                      }
                      className="font-normal"
                    >
                      {configLabel(r)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={r.active}
                      aria-label={`${r.name} active`}
                      onCheckedChange={(active) => handleToggleActive(r, active)}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${r.name}`}
                      onClick={() => setEditing(r)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${r.name}`}
                      onClick={() => handleDelete(r)}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {editing ? (
        <ReportDialog
          key={editing.id || "new"}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function ReportDialog({ initial, onClose }: { initial: Report; onClose: () => void }) {
  const p = usePortal();
  const [form, setForm] = useState(initial);
  const [submitting, setSubmitting] = useState(false);
  const isNew = !initial.id;
  const units = p.businessUnits.filter((b) => b.companyId === form.companyId);
  const set = (patch: Partial<Report>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;
    const publicEmbedUrl = parsePublicEmbedUrl(form.publicEmbedUrl);
    if (form.publicEmbedUrl.trim() && !publicEmbedUrl) {
      toast.error("That is not a Power BI embed link. Paste the link or embed code from Power BI.");
      return;
    }
    const workspaceId = form.workspaceId.trim();
    const powerBiReportId = form.powerBiReportId.trim();
    if (workspaceId && !isGuid(workspaceId)) {
      toast.error("Power BI Workspace ID must be a valid GUID.");
      return;
    }
    if (powerBiReportId && !isGuid(powerBiReportId)) {
      toast.error("Power BI Report ID must be a valid GUID.");
      return;
    }
    setSubmitting(true);
    try {
      await p.saveReport({
        ...form,
        name,
        description: form.description.trim(),
        icon: form.icon?.trim() ?? "",
        workspaceId,
        powerBiReportId,
        publicEmbedUrl,
        id: isNew ? crypto.randomUUID() : form.id,
        addedAt: isNew ? new Date().toISOString().slice(0, 10) : form.addedAt,
      });
      toast.success(isNew ? `${name} added` : `${name} updated`);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save report");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-xl p-4 sm:max-w-2xl sm:p-6">
        <DialogHeader>
          <DialogTitle>{isNew ? "Add report" : "Edit report"}</DialogTitle>
          <DialogDescription>
            Link an existing Power BI report and choose who can see it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="r-name">Display name</Label>
            <Input
              id="r-name"
              required
              maxLength={100}
              className="h-11 text-base sm:h-9 sm:text-sm"
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-desc">Description</Label>
            <Textarea
              id="r-desc"
              rows={2}
              maxLength={300}
              className="text-base sm:text-sm"
              value={form.description}
              onChange={(e) => set({ description: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="r-cat">Category</Label>
              <Select value={form.categoryId} onValueChange={(categoryId) => set({ categoryId })}>
                <SelectTrigger id="r-cat" className="h-11 sm:h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {p.categories.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="min-h-[40px] sm:min-h-[32px]">
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-company">Company</Label>
              <Select
                value={form.companyId}
                onValueChange={(companyId) => set({ companyId, businessUnitIds: [] })}
              >
                <SelectTrigger id="r-company" className="h-11 sm:h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {p.companies.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="min-h-[40px] sm:min-h-[32px]">
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <fieldset className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-medium leading-none text-foreground">Icon</legend>
              <button
                type="button"
                aria-pressed={!form.icon}
                onClick={() => set({ icon: "" })}
                className={cn(
                  "min-h-[32px] text-xs font-medium transition-colors",
                  !form.icon
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground hover:underline",
                )}
              >
                {!form.icon ? "Using category default" : "Reset to category default"}
              </button>
            </div>
            <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5 sm:block">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                  {(() => {
                    const PreviewIcon = reportIcon(form);
                    return <PreviewIcon className="size-5" />;
                  })()}
                </div>
                <span className="text-xs text-muted-foreground sm:hidden">Preview icon</span>
              </div>
              <div
                className="grid flex-1 grid-cols-6 gap-2 sm:grid-cols-8 sm:gap-1.5"
                role="group"
                aria-label="Choose report icon"
              >
                {REPORT_ICON_OPTIONS.map((opt) => {
                  const OptionIcon = opt.icon;
                  const selected = form.icon === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.label}
                      aria-label={opt.label}
                      aria-pressed={selected}
                      disabled={submitting}
                      onClick={() => set({ icon: opt.id })}
                      className={cn(
                        "flex min-h-[42px] w-full items-center justify-center rounded-md border transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring sm:size-9 sm:min-h-0",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-transparent bg-background text-muted-foreground hover:border-border hover:text-foreground",
                      )}
                    >
                      <OptionIcon className="size-4.5 sm:size-4" />
                    </button>
                  );
                })}
              </div>
            </div>
          </fieldset>
          <CheckList
            legend="Business units"
            options={units.map((b) => ({ value: b.id, label: b.name }))}
            selected={form.businessUnitIds}
            onChange={(businessUnitIds) => set({ businessUnitIds })}
            empty="This company has no business units yet."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="r-ws">Power BI Workspace ID</Label>
              <Input
                id="r-ws"
                maxLength={64}
                className="h-11 font-mono text-xs sm:h-9"
                placeholder="00000000-0000-0000-0000-000000000000"
                value={form.workspaceId}
                onChange={(e) => set({ workspaceId: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-rid">Power BI Report ID</Label>
              <Input
                id="r-rid"
                maxLength={64}
                className="h-11 font-mono text-xs sm:h-9"
                placeholder="00000000-0000-0000-0000-000000000000"
                value={form.powerBiReportId}
                onChange={(e) => set({ powerBiReportId: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-public">Public embed link (dummy reports only)</Label>
            <Textarea
              id="r-public"
              rows={2}
              maxLength={2000}
              className="text-base sm:text-sm"
              placeholder="Paste the Power BI link or embed code"
              value={form.publicEmbedUrl}
              onChange={(e) => set({ publicEmbedUrl: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Anyone who has this link can open the report without signing in, whatever roles are
              chosen below. Do not use it for confidential reports.
            </p>
          </div>
          <CheckList
            legend="Visible to roles"
            options={ROLES.map((r) => ({ value: r, label: r }))}
            selected={form.visibleRoles}
            onChange={(visibleRoles) => set({ visibleRoles })}
          />
          <label className="flex min-h-[40px] items-center gap-2 text-sm text-foreground">
            <Switch checked={form.active} onCheckedChange={(active) => set({ active })} />
            Active (shown to users)
          </label>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              className="h-11 sm:h-9"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" className="h-11 sm:h-9" disabled={submitting}>
              {isNew ? "Add report" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
