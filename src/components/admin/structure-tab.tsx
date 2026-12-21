import { Building2, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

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
            <article key={c.id} className="rounded-lg border bg-card p-4 shadow-(--shadow-card)">
              <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                <Building2 className="size-4 text-primary" />
                {c.name}
              </h3>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {units.length ? (
                  units.map((b) => (
                    <Badge key={b.id} variant="secondary" className="font-normal">
                      {b.name}
                    </Badge>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">No business units yet.</p>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <div className="space-y-4">
        {p.isSuperAdmin ? (
          <form
            onSubmit={addCompany}
            className="rounded-lg border bg-card p-4 shadow-(--shadow-card)"
          >
            <h3 className="text-base font-semibold text-foreground">Add company</h3>
            <div className="mt-3 space-y-1.5">
              <Label htmlFor="new-company">Company name</Label>
              <Input
                id="new-company"
                required
                maxLength={120}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <Button type="submit" className="mt-3 w-full">
              <Plus className="size-4" />
              Add company
            </Button>
          </form>
        ) : null}
        <form onSubmit={addUnit} className="rounded-lg border bg-card p-4 shadow-(--shadow-card)">
          <h3 className="text-base font-semibold text-foreground">Add business unit</h3>
          <div className="mt-3 space-y-1.5">
            <Label htmlFor="new-unit-company">Company</Label>
            <Select value={unitCompanyId} onValueChange={setUnitCompanyId}>
              <SelectTrigger id="new-unit-company">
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
          <div className="mt-3 space-y-1.5">
            <Label htmlFor="new-unit">Business unit name</Label>
            <Input
              id="new-unit"
              required
              maxLength={60}
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
            />
          </div>
          <Button type="submit" className="mt-3 w-full">
            <Plus className="size-4" />
            Add business unit
          </Button>
        </form>
      </div>
    </div>
  );
}
