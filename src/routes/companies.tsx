import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2, Check, Plus } from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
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
            <article
              key={c.id}
              className="flex flex-col rounded-xl border bg-card p-4 shadow-(--shadow-card) sm:p-5"
            >
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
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
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  {units.map((b) => b.name).join(" · ")}
                </p>
              ) : null}
              <Button
                className="mt-4 h-11 w-full sm:h-9"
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
