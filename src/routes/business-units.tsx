import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Network, Plus } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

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
            <Button asChild variant="outline" className="h-10 w-full sm:h-9 sm:w-auto">
              <Link to="/admin" search={{ tab: "structure" }}>
                <Plus className="size-4" />
                Add business unit
              </Link>
            </Button>
          ) : undefined
        }
      />
      {units.length ? (
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {units.map((b) => {
            const count = p.accessibleReports.filter(
              (r) => r.companyId === b.companyId && r.businessUnitIds.includes(b.id),
            ).length;
            const selected = p.selectedBusinessUnitId === b.id;
            return (
              <Link
                key={b.id}
                to="/reports"
                onClick={() => p.selectBusinessUnit(b.id)}
                className={cn(
                  "group flex flex-col rounded-xl border bg-card p-4 shadow-(--shadow-card) transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md sm:p-5",
                  selected
                    ? "border-primary/60 bg-gradient-to-br from-card to-accent/35"
                    : "hover:border-primary/40",
                )}
              >
                <div className="flex w-full items-start gap-3">
                  <div
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-lg",
                      selected
                        ? "bg-primary text-primary-foreground"
                        : "bg-accent text-accent-foreground",
                    )}
                  >
                    <Network className="size-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-semibold text-foreground">{b.name}</h2>
                    <p className="text-sm tabular-nums text-muted-foreground">
                      {count} {count === 1 ? "report" : "reports"}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex w-full items-center justify-between border-t border-border/60 pt-3 text-xs font-medium">
                  {selected ? (
                    <span className="inline-flex items-center gap-1.5 text-primary">
                      <Check className="size-3.5" />
                      Selected unit
                    </span>
                  ) : (
                    <span className="text-muted-foreground transition-colors group-hover:text-primary">
                      View {b.name} reports
                    </span>
                  )}
                  <ArrowRight className="size-3.5 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary" />
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <EmptyState title="This company has no business units yet" />
      )}
    </div>
  );
}
