import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2, Check, Plus } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/companies")({
  head: () => pageHead("Companies", "Companies available in the reporting portal."),
  component: Companies,
});

function Companies() {
  const p = usePortal();
  return (
    <div>
      <PageHeader
        title="Companies"
        description="Choose the company whose reports you want to see."
        actions={
          p.isSuperAdmin ? (
            <Button asChild variant="outline">
              <Link to="/admin" search={{ tab: "structure" }}>
                <Plus className="size-4" />
                Add company
              </Link>
            </Button>
          ) : undefined
        }
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {p.companies.map((c) => {
          const units = p.businessUnits.filter((b) => b.companyId === c.id);
          const count = p.accessibleReports.filter((r) => r.companyId === c.id).length;
          const selected = c.id === p.selectedCompanyId;
          return (
            <article key={c.id} className="rounded-lg border bg-card p-5 shadow-(--shadow-card)">
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                  <Building2 className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-semibold text-foreground">{c.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {units.length} business {units.length === 1 ? "unit" : "units"} · {count}{" "}
                    {count === 1 ? "report" : "reports"}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {units.map((b) => (
                  <Badge key={b.id} variant="secondary" className="font-normal">
                    {b.name}
                  </Badge>
                ))}
              </div>
              <Button
                className="mt-4 w-full"
                variant={selected ? "secondary" : "default"}
                disabled={selected}
                onClick={() => p.selectCompany(c.id)}
              >
                {selected ? (
                  <>
                    <Check className="size-4" />
                    Selected
                  </>
                ) : (
                  "Select company"
                )}
              </Button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
