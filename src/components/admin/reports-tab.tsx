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
import { parsePublicEmbedUrl, ROLES, type Report } from "@/lib/portal-data";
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

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {p.reports.length} reports in your authorized scope.
        </p>
        <Button onClick={startNew}>
          <Plus className="size-4" />
          Add report
        </Button>
      </div>
      <div className="overflow-x-auto rounded-lg border">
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
                      {r.workspaceId && r.powerBiReportId
                        ? "IDs set"
                        : r.publicEmbedUrl
                          ? "Public link"
                          : "Not configured"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={r.active}
                      aria-label={`${r.name} active`}
                      onCheckedChange={(active) => {
                        void p.saveReport({ ...r, active }).catch((err) => {
                          toast.error(
                            err instanceof Error ? err.message : "Could not update report",
                          );
                        });
                      }}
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
                      onClick={() => {
                        void p
                          .deleteReport(r.id)
                          .then(() => toast.success(`${r.name} deleted`))
                          .catch((err) => {
                            toast.error(
                              err instanceof Error ? err.message : "Could not delete report",
                            );
                          });
                      }}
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
    setSubmitting(true);
    try {
      await p.saveReport({
        ...form,
        name,
        description: form.description.trim(),
        icon: form.icon?.trim() ?? "",
        workspaceId: form.workspaceId.trim(),
        powerBiReportId: form.powerBiReportId.trim(),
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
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
              value={form.description}
              onChange={(e) => set({ description: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="r-cat">Category</Label>
              <Select value={form.categoryId} onValueChange={(categoryId) => set({ categoryId })}>
                <SelectTrigger id="r-cat">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {p.categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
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
                <SelectTrigger id="r-company">
                  <SelectValue />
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
          </div>
          <fieldset className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-medium leading-none text-foreground">Icon</legend>
              <button
                type="button"
                aria-pressed={!form.icon}
                onClick={() => set({ icon: "" })}
                className={cn(
                  "text-xs font-medium transition-colors",
                  !form.icon
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground hover:underline",
                )}
              >
                {!form.icon ? "Using category default" : "Reset to category default"}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/20 p-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                {(() => {
                  const PreviewIcon = reportIcon(form);
                  return <PreviewIcon className="size-5" />;
                })()}
              </div>
              <div
                className="grid flex-1 grid-cols-6 gap-1.5 sm:grid-cols-8"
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
                        "flex size-9 items-center justify-center rounded-md border transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-transparent bg-background text-muted-foreground hover:border-border hover:text-foreground",
                      )}
                    >
                      <OptionIcon className="size-4" />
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
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Switch checked={form.active} onCheckedChange={(active) => set({ active })} />
            Active (shown to users)
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">{isNew ? "Add report" : "Save changes"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
