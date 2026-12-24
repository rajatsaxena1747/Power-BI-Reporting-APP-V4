import { Link } from "@tanstack/react-router";
import { ArrowRight, Building2, Network, Star } from "lucide-react";

import { usePortal } from "@/components/portal-provider";
import { Button } from "@/components/ui/button";
import { reportIcon } from "@/lib/category-icons";
import type { Report } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

export function ReportCard({ report }: { report: Report }) {
  const p = usePortal();
  const Icon = reportIcon(report);
  const favourite = p.favouriteIds.includes(report.id);
  const businessUnits =
    report.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") || "No business unit";

  return (
    <article
      data-testid="report-card"
      className="flex flex-col rounded-xl border bg-card p-4 shadow-(--shadow-card) transition-colors duration-150 hover:border-primary/40"
    >
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <Icon className="size-4.5" />
        </div>
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-foreground sm:truncate sm:text-base">
            {report.name}
          </h3>
          <p className="mt-0.5 truncate text-xs font-medium text-primary/90">
            {p.categoryName(report.categoryId)}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 -mt-1.5 size-11 shrink-0 rounded-full md:size-8"
          aria-pressed={favourite}
          aria-label={
            favourite ? `Remove ${report.name} from favourites` : `Add ${report.name} to favourites`
          }
          onClick={() => p.toggleFavourite(report.id)}
        >
          <Star
            className={cn(
              "size-4.5 md:size-4",
              favourite ? "fill-primary text-primary" : "text-muted-foreground",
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
      <dl className="mt-3 flex flex-col gap-1 text-xs text-muted-foreground">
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
      <Button asChild size="sm" className="mt-4 h-11 w-full text-sm sm:h-9">
        <Link to="/reports/$reportId" params={{ reportId: report.id }}>
          Open Report
          <ArrowRight className="size-4" />
        </Link>
      </Button>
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
