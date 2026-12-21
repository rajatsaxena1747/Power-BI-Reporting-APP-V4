import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Network, Plus } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/business-units")({
  head: () =>
    pageHead("Business Units", "Business units of the selected company and their reports."),
  component: BusinessUnits,
});

function BusinessUnits() {
  const p = usePortal();
  const units = p.businessUnits.filter((b) => b.companyId === p.selectedCompanyId);
  return (
    <div>
      <PageHeader
        title="Business Units"
        description={p.companyName(p.selectedCompanyId)}
        actions={
          p.isAdmin ? (
            <Button asChild variant="outline">
              <Link to="/admin" search={{ tab: "structure" }}>
                <Plus className="size-4" />
                Add business unit
              </Link>
            </Button>
          ) : undefined
        }
      />
      {units.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {units.map((b) => {
            const count = p.accessibleReports.filter(
              (r) => r.companyId === b.companyId && r.businessUnitIds.includes(b.id),
            ).length;
            const selected = p.selectedBusinessUnitId === b.id;
            return (
              <article key={b.id} className="rounded-lg border bg-card p-5 shadow-(--shadow-card)">
                <div className="flex items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                    <Network className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-semibold text-foreground">{b.name}</h2>
                    <p className="text-sm text-muted-foreground">
                      {count} {count === 1 ? "report" : "reports"}
                    </p>
                  </div>
                  {selected ? <Badge>Selected</Badge> : null}
                </div>
                <Button asChild className="mt-4 w-full" variant={selected ? "default" : "outline"}>
                  <Link to="/reports" onClick={() => p.selectBusinessUnit(b.id)}>
                    View {b.name} reports
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState title="This company has no business units yet" />
      )}
    </div>
  );
}
