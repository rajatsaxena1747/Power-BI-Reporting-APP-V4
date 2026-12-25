import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Building2, Check, Plus } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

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
            <Button asChild variant="outline" className="h-10 w-full sm:h-9 sm:w-auto">
              <Link to="/admin" search={{ tab: "structure" }}>
                <Plus className="size-4" />
                Add company
              </Link>
            </Button>
          ) : undefined
        }
      />
      <div className="grid gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
        {p.companies.map((c) => {
          const units = p.businessUnits.filter((b) => b.companyId === c.id);
          const count = p.accessibleReports.filter((r) => r.companyId === c.id).length;
          const selected = c.id === p.selectedCompanyId;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={selected}
              onClick={() => {
                if (!selected) p.selectCompany(c.id);
              }}
              className={cn(
                "group flex flex-col rounded-xl border bg-card p-4 text-left shadow-(--shadow-card) transition-all duration-150 sm:p-5",
                selected
                  ? "border-primary/60 bg-gradient-to-br from-card to-accent/35"
                  : "cursor-pointer hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md",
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
                  <Building2 className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-base font-semibold text-foreground">{c.name}</h2>
                  <p className="text-sm tabular-nums text-muted-foreground">
                    {units.length} business {units.length === 1 ? "unit" : "units"} · {count}{" "}
                    {count === 1 ? "report" : "reports"}
                  </p>
                </div>
              </div>
              {units.length ? (
                <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {units.map((b) => b.name).join(" · ")}
                </p>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">No business units yet</p>
              )}
              <div className="mt-4 flex w-full items-center justify-between border-t border-border/60 pt-3 text-xs font-medium">
                {selected ? (
                  <span className="inline-flex items-center gap-1.5 text-primary">
                    <Check className="size-3.5" />
                    Active company
                  </span>
                ) : (
                  <span className="text-muted-foreground transition-colors group-hover:text-primary">
                    Switch to company
                  </span>
                )}
                {!selected ? (
                  <ArrowRight className="size-3.5 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary" />
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
