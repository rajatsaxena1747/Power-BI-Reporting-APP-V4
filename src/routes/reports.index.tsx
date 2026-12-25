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
import { categoryIcon, categoryTone } from "@/lib/category-icons";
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

      <div className="mb-3 flex flex-col gap-2.5 sm:mb-4 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
        <div className="relative min-w-0 w-full sm:max-w-xs sm:flex-1 sm:basis-56">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search reports"
            placeholder="Search reports"
            className="h-11 pl-9 text-base sm:h-9 sm:text-sm"
            value={q ?? ""}
            onChange={(e) => void setSearch({ q: e.target.value })}
          />
        </div>
        <div className="flex items-center gap-2 sm:flex-1 sm:flex-wrap">
          <Select value={sortId} onValueChange={(v) => void setSearch({ sort: v })}>
            <SelectTrigger
              aria-label="Sort reports"
              className="h-10 min-w-0 flex-1 sm:h-9 sm:w-44 sm:flex-none"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REPORT_SORTS.map((s) => (
                <SelectItem key={s.id} value={s.id} className="min-h-[40px] sm:min-h-[32px]">
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="Layout"
            className="shrink-0"
            value={listView ? "list" : "cards"}
            onValueChange={(v) => {
              if (v) void setSearch({ view: v });
            }}
          >
            <ToggleGroupItem value="cards" aria-label="Card view" className="size-10 sm:h-9 sm:w-9">
              <LayoutGrid className="size-4" />
            </ToggleGroupItem>
            <ToggleGroupItem value="list" aria-label="List view" className="size-10 sm:h-9 sm:w-9">
              <List className="size-4" />
            </ToggleGroupItem>
          </ToggleGroup>
          <p
            className="ml-auto hidden text-sm tabular-nums text-muted-foreground sm:block"
            aria-live="polite"
          >
            {shown.length} {shown.length === 1 ? "report" : "reports"}
          </p>
        </div>
        <p className="text-xs tabular-nums text-muted-foreground sm:hidden" aria-live="polite">
          Showing {shown.length} {shown.length === 1 ? "report" : "reports"}
        </p>
      </div>

      <div
        className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:mb-6 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
        role="group"
        aria-label="Report categories"
      >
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
                "inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm transition-colors duration-150 sm:min-h-[34px] sm:px-3",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              {c.id ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    active ? "bg-primary-foreground/90" : categoryTone(c.id).dot,
                  )}
                />
              ) : null}
              {c.name}
              <span
                className={cn(
                  "text-xs tabular-nums",
                  active ? "opacity-80" : "text-muted-foreground",
                )}
              >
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
            const tone = categoryTone(c.id);
            const reports = matching.filter((r) => r.categoryId === c.id);
            if (term && !reports.length && !category) return null;
            return (
              <section key={c.id} aria-label={c.name}>
                <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                  <span
                    className={cn("flex size-6 items-center justify-center rounded-md", tone.badge)}
                  >
                    <Icon className="size-3.5" />
                  </span>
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
