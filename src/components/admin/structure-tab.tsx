import { Building2, Plus } from "lucide-react";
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

export function StructureTab() {
  const p = usePortal();
  const [companyName, setCompanyName] = useState("");
  const [unitName, setUnitName] = useState("");
  const [unitCompanyId, setUnitCompanyId] = useState(p.selectedCompanyId);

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

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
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
      </div>
    </div>
  );
}
