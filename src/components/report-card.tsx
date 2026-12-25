import { Link } from "@tanstack/react-router";
import { ArrowRight, Building2, Network, Star } from "lucide-react";

import { usePortal } from "@/components/portal-provider";
import { Button } from "@/components/ui/button";
import { categoryTone, reportIcon } from "@/lib/category-icons";
import type { Report } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

export function ReportCard({ report }: { report: Report }) {
  const p = usePortal();
  const Icon = reportIcon(report);
  const tone = categoryTone(report.categoryId);
  const favourite = p.favouriteIds.includes(report.id);
  const businessUnits =
    report.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") || "No business unit";

  return (
    <article
      data-testid="report-card"
      className={cn(
        "group relative flex flex-col rounded-xl border bg-card p-4 shadow-(--shadow-card) transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md focus-within:ring-2 focus-within:ring-ring",
        tone.hoverBorder,
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-lg transition-transform duration-150 group-hover:scale-[1.03]",
            tone.badge,
          )}
        >
          <Icon className="size-4.5" />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground sm:truncate sm:text-base">
            <Link
              to="/reports/$reportId"
              params={{ reportId: report.id }}
              className="outline-none after:absolute after:inset-0 after:rounded-xl"
            >
              {report.name}
            </Link>
          </h3>
          <p className={cn("mt-0.5 truncate text-xs font-medium", tone.text)}>
            {p.categoryName(report.categoryId)}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="relative z-10 -mr-2 -mt-1.5 size-11 shrink-0 rounded-full md:size-8"
          aria-pressed={favourite}
          aria-label={
            favourite ? `Remove ${report.name} from favourites` : `Add ${report.name} to favourites`
          }
          onClick={() => p.toggleFavourite(report.id)}
        >
          <Star
            className={cn(
              "size-4.5 transition-colors md:size-4",
              favourite
                ? "fill-primary text-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          />
        </Button>
      </div>
      {report.description ? (
        <p className="mt-2.5 line-clamp-2 min-h-10 text-sm text-muted-foreground">
          {report.description}
        </p>
      ) : (
        <div className="mt-2.5 hidden min-h-10 sm:block" />
      )}
      <div className="mt-3.5 flex items-end justify-between gap-3 border-t border-border/60 pt-3">
        <dl className="min-w-0 space-y-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Building2 className="size-3.5 shrink-0" />
            <dt className="sr-only">Company</dt>
            <dd className="truncate">{p.companyName(report.companyId)}</dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Network className="size-3.5 shrink-0" />
            <dt className="sr-only">Business unit</dt>
            <dd className="truncate">{businessUnits}</dd>
          </div>
        </dl>
        <span
          aria-hidden="true"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-primary"
        >
          Open
          <ArrowRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
        </span>
      </div>
    </article>
  );
}

export function ReportGrid({ reports }: { reports: Report[] }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
      {reports.map((r) => (
        <ReportCard key={r.id} report={r} />
      ))}
    </div>
  );
}
