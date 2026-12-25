import { Building2, Check, Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { usePortal } from "@/components/portal-provider";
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
import { categoryTone } from "@/lib/category-icons";
import { cn } from "@/lib/utils";

function slugifyCategoryId(name: string, existingIds: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "category";
  if (!existingIds.has(base)) return base;
  let suffix = 2;
  while (existingIds.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

export function StructureTab() {
  const p = usePortal();
  const [companyName, setCompanyName] = useState("");
  const [unitName, setUnitName] = useState("");
  const [unitCompanyId, setUnitCompanyId] = useState(p.selectedCompanyId);
  const [categoryName, setCategoryName] = useState("");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState("");
  const [busyCategoryId, setBusyCategoryId] = useState<string | null>(null);

  const addCompany = async (e: FormEvent) => {
    e.preventDefault();
    const name = companyName.trim();
    if (!name) return;
    if (p.companies.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      toast.error("A company with this name already exists");
      return;
    }
    try {
      await p.addCompany({ id: crypto.randomUUID(), name });
      setCompanyName("");
      toast.success(`${name} added`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add company");
    }
  };

  const addUnit = async (e: FormEvent) => {
    e.preventDefault();
    const name = unitName.trim();
    if (!name || !unitCompanyId) return;
    const exists = p.businessUnits.some(
      (b) => b.companyId === unitCompanyId && b.name.toLowerCase() === name.toLowerCase(),
    );
    if (exists) {
      toast.error("This company already has a business unit with this name");
      return;
    }
    try {
      await p.addBusinessUnit({ id: crypto.randomUUID(), companyId: unitCompanyId, name });
      setUnitName("");
      toast.success(`${name} added`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add business unit");
    }
  };

  const addCategory = async (e: FormEvent) => {
    e.preventDefault();
    const name = categoryName.trim();
    if (!name) return;
    if (p.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      toast.error("A category with this name already exists");
      return;
    }
    const id = slugifyCategoryId(name, new Set(p.categories.map((c) => c.id)));
    try {
      await p.saveCategory({ id, name });
      setCategoryName("");
      toast.success(`${name} added`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add category");
    }
  };

  const startRenameCategory = (id: string, name: string) => {
    setEditingCategoryId(id);
    setEditingCategoryName(name);
  };

  const cancelRenameCategory = () => {
    setEditingCategoryId(null);
    setEditingCategoryName("");
  };

  const submitRenameCategory = async (id: string) => {
    const name = editingCategoryName.trim();
    if (!name) return;
    if (p.categories.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) {
      toast.error("A category with this name already exists");
      return;
    }
    setBusyCategoryId(id);
    try {
      await p.saveCategory({ id, name });
      setEditingCategoryId(null);
      setEditingCategoryName("");
      toast.success("Category renamed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not rename category");
    } finally {
      setBusyCategoryId(null);
    }
  };

  const removeCategory = async (id: string, name: string) => {
    const count = p.reports.filter((r) => r.categoryId === id).length;
    if (count > 0) {
      toast.error(
        `Move or delete the ${count} report${count === 1 ? "" : "s"} in ${name} before deleting it`,
      );
      return;
    }
    setBusyCategoryId(id);
    try {
      await p.deleteCategory(id);
      toast.success(`${name} deleted`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete category");
    } finally {
      setBusyCategoryId(null);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <div className="space-y-3">
          {p.companies.map((c) => {
            const units = p.businessUnits.filter((b) => b.companyId === c.id);
            return (
              <article key={c.id} className="rounded-xl border bg-card p-4 shadow-(--shadow-card)">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex min-w-0 items-center gap-2 text-base font-semibold text-foreground">
                    <Building2 className="size-4 shrink-0 text-primary" />
                    <span className="truncate">{c.name}</span>
                  </h3>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {units.length} {units.length === 1 ? "unit" : "units"}
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                  {units.length ? units.map((b) => b.name).join(" · ") : "No business units yet."}
                </p>
              </article>
            );
          })}
        </div>

        <section className="rounded-xl border bg-card p-4 shadow-(--shadow-card)">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <Tag className="size-4 shrink-0 text-primary" />
              Report categories
            </h3>
            <span className="text-xs tabular-nums text-muted-foreground">
              {p.categories.length} {p.categories.length === 1 ? "category" : "categories"}
            </span>
          </div>
          <div className="mt-3 divide-y rounded-lg border">
            {p.categories.map((cat) => {
              const count = p.reports.filter((r) => r.categoryId === cat.id).length;
              const tone = categoryTone(cat.id);
              const isEditing = editingCategoryId === cat.id;
              const isBusy = busyCategoryId === cat.id;
              return (
                <div key={cat.id} className="flex items-center gap-2.5 px-3 py-2.5">
                  <span className={cn("size-2.5 shrink-0 rounded-full", tone.dot)} />
                  {isEditing ? (
                    <form
                      className="flex min-w-0 flex-1 items-center gap-1.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void submitRenameCategory(cat.id);
                      }}
                    >
                      <Input
                        autoFocus
                        maxLength={60}
                        aria-label={`Rename ${cat.name}`}
                        value={editingCategoryName}
                        onChange={(e) => setEditingCategoryName(e.target.value)}
                        className="h-9 flex-1 text-sm"
                        disabled={isBusy}
                      />
                      <Button
                        type="submit"
                        size="icon"
                        variant="default"
                        className="size-9 shrink-0"
                        disabled={isBusy || !editingCategoryName.trim()}
                        aria-label="Save category name"
                      >
                        <Check className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-9 shrink-0"
                        disabled={isBusy}
                        onClick={cancelRenameCategory}
                        aria-label="Cancel rename"
                      >
                        <X className="size-4" />
                      </Button>
                    </form>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{cat.name}</p>
                        <p className="text-xs tabular-nums text-muted-foreground">
                          {count} {count === 1 ? "report" : "reports"}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
                        aria-label={`Rename ${cat.name}`}
                        disabled={isBusy}
                        onClick={() => startRenameCategory(cat.id, cat.name)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-8 shrink-0 text-muted-foreground hover:text-destructive disabled:opacity-40"
                        aria-label={`Delete ${cat.name}`}
                        title={
                          count > 0
                            ? `Reassign ${count} report${count === 1 ? "" : "s"} before deleting`
                            : `Delete ${cat.name}`
                        }
                        disabled={isBusy || count > 0}
                        onClick={() => void removeCategory(cat.id, cat.name)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Categories with assigned reports cannot be deleted until those reports are moved.
          </p>
        </section>
      </div>

      <div className="space-y-4">
        {p.isSuperAdmin ? (
          <form
            onSubmit={addCompany}
            className="rounded-xl border bg-card p-4 shadow-(--shadow-card)"
          >
            <h3 className="text-base font-semibold text-foreground">Add company</h3>
            <div className="mt-3 space-y-1.5">
              <Label htmlFor="new-company">Company name</Label>
              <Input
                id="new-company"
                required
                maxLength={120}
                className="h-11 text-base sm:h-9 sm:text-sm"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <Button type="submit" className="mt-3 h-11 w-full sm:h-9">
              <Plus className="size-4" />
              Add company
            </Button>
          </form>
        ) : null}

        <form onSubmit={addUnit} className="rounded-xl border bg-card p-4 shadow-(--shadow-card)">
          <h3 className="text-base font-semibold text-foreground">Add business unit</h3>
          <div className="mt-3 space-y-1.5">
            <Label htmlFor="new-unit-company">Company</Label>
            <Select value={unitCompanyId} onValueChange={setUnitCompanyId}>
              <SelectTrigger id="new-unit-company" className="h-11 sm:h-9">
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
          <div className="mt-3 space-y-1.5">
            <Label htmlFor="new-unit">Business unit name</Label>
            <Input
              id="new-unit"
              required
              maxLength={60}
              className="h-11 text-base sm:h-9 sm:text-sm"
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
            />
          </div>
          <Button type="submit" className="mt-3 h-11 w-full sm:h-9">
            <Plus className="size-4" />
            Add business unit
          </Button>
        </form>

        <form
          onSubmit={addCategory}
          className="rounded-xl border bg-card p-4 shadow-(--shadow-card)"
        >
          <h3 className="text-base font-semibold text-foreground">Add category</h3>
          <div className="mt-3 space-y-1.5">
            <Label htmlFor="new-category">Category name</Label>
            <Input
              id="new-category"
              required
              maxLength={60}
              placeholder="e.g. HR Reports"
              className="h-11 text-base sm:h-9 sm:text-sm"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
            />
          </div>
          <Button type="submit" className="mt-3 h-11 w-full sm:h-9">
            <Plus className="size-4" />
            Add category
          </Button>
        </form>
      </div>
    </div>
  );
}
