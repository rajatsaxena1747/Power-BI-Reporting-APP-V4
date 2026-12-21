import { createFileRoute } from "@tanstack/react-router";
import { LayoutGrid, List, Search } from "lucide-react";
import { z } from "zod";

import { EmptyState, PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { ReportGrid } from "@/components/report-card";
import { ReportTable } from "@/components/report-table";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { categoryIcon } from "@/lib/category-icons";
import { pageHead } from "@/lib/head";
import { REPORT_SORTS, searchReports, sortReports } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  category: z.string().optional(),
  q: z.string().optional(),
  sort: z.string().optional(),
  view: z.string().optional(),
});

export const Route = createFileRoute("/reports/")({
  validateSearch: searchSchema,
  head: () =>
    pageHead("All Reports", "Browse Power BI reports by category, company and business unit."),
  component: ReportsPage,
});

function ReportsPage() {
  const p = usePortal();
  const { category, q, sort, view } = Route.useSearch();
  const navigate = Route.useNavigate();
  /** Updates the given filters, keeps the others; an empty value removes that filter. */
  const setSearch = (patch: { category?: string; q?: string; sort?: string; view?: string }) =>
    navigate({
      to: ".",
      replace: true,
      search: (prev) => {
        const next = { ...prev, ...patch };
        return {
          ...(next.category ? { category: next.category } : {}),
          ...(next.q ? { q: next.q } : {}),
          ...(next.sort && next.sort !== "default" ? { sort: next.sort } : {}),
          ...(next.view === "list" ? { view: "list" } : {}),
        };
      },
    });

  const term = (q ?? "").trim();
  const sortId = REPORT_SORTS.some((s) => s.id === sort) ? (sort ?? "default") : "default";
  const listView = view === "list";
  const matching = sortReports(searchReports(p.scopedReports, term), sortId);
  const shownCategories = p.categories.filter((c) => !category || c.id === category);
  const shown = matching.filter((r) => !category || r.categoryId === category);

  return (
    <div>
      <PageHeader
        title="All Reports"
        description={`${p.companyName(p.selectedCompanyId)} · ${p.businessUnitName(p.selectedBusinessUnitId)}`}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search reports"
            placeholder="Search reports"
            className="pl-8"
            value={q ?? ""}
            onChange={(e) => void setSearch({ q: e.target.value })}
          />
        </div>
        <Select value={sortId} onValueChange={(v) => void setSearch({ sort: v })}>
          <SelectTrigger aria-label="Sort reports" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REPORT_SORTS.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Layout"
          value={listView ? "list" : "cards"}
          onValueChange={(v) => {
            if (v) void setSearch({ view: v });
          }}
        >
          <ToggleGroupItem value="cards" aria-label="Card view">
            <LayoutGrid className="size-4" />
          </ToggleGroupItem>
          <ToggleGroupItem value="list" aria-label="List view">
            <List className="size-4" />
          </ToggleGroupItem>
        </ToggleGroup>
        <p className="ml-auto text-sm text-muted-foreground" aria-live="polite">
          {shown.length} {shown.length === 1 ? "report" : "reports"}
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Report categories">
        {[{ id: "", name: "All categories" }, ...p.categories].map((c) => {
          const active = (category ?? "") === c.id;
          const count = c.id
            ? matching.filter((r) => r.categoryId === c.id).length
            : matching.length;
          return (
            <button
              key={c.id || "all"}
              type="button"
              aria-pressed={active}
              onClick={() => void setSearch({ category: c.id })}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              {c.name}
              <span className={cn("text-xs", active ? "opacity-80" : "text-muted-foreground")}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {listView ? (
        shown.length ? (
          <ReportTable reports={shown} />
        ) : (
          <EmptyState
            title={term ? "No reports match your search" : "No reports assigned yet"}
            {...(term ? {} : { hint: "An administrator can assign reports to this category." })}
          />
        )
      ) : (
        <div className="space-y-8">
          {shownCategories.map((c) => {
            const Icon = categoryIcon(c.id);
            const reports = matching.filter((r) => r.categoryId === c.id);
            if (term && !reports.length && !category) return null;
            return (
              <section key={c.id} aria-label={c.name}>
                <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                  <Icon className="size-4 text-primary" />
                  {c.name}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({reports.length})
                  </span>
                </h2>
                {reports.length ? (
                  <ReportGrid reports={reports} />
                ) : (
                  <EmptyState
                    title={term ? "No reports match your search" : "No reports assigned yet"}
                    {...(term
                      ? {}
                      : { hint: "An administrator can assign reports to this category." })}
                  />
                )}
              </section>
            );
          })}
          {term && !category && !matching.length ? (
            <EmptyState title="No reports match your search" />
          ) : null}
        </div>
      )}
    </div>
  );
}
