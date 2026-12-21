import { Link } from "@tanstack/react-router";
import { ArrowRight, Building2, Network, Star } from "lucide-react";

import { usePortal } from "@/components/portal-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { categoryIcon } from "@/lib/category-icons";
import type { Report } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

export function ReportCard({ report }: { report: Report }) {
  const p = usePortal();
  const Icon = categoryIcon(report.categoryId);
  const favourite = p.favouriteIds.includes(report.id);

  return (
    <article
      data-testid="report-card"
      className="flex flex-col rounded-lg border bg-card p-4 shadow-(--shadow-card) transition-colors hover:border-primary/40"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Icon className="size-4.5" />
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 -mt-2 size-8"
          aria-pressed={favourite}
          aria-label={
            favourite ? `Remove ${report.name} from favourites` : `Add ${report.name} to favourites`
          }
          onClick={() => p.toggleFavourite(report.id)}
        >
          <Star
            className={cn(
              "size-4",
              favourite ? "fill-primary text-primary" : "text-muted-foreground",
            )}
          />
        </Button>
      </div>
      <h3 className="mt-3 truncate text-base font-semibold text-foreground">{report.name}</h3>
      <Badge variant="secondary" className="mt-1.5 w-fit font-normal">
        {p.categoryName(report.categoryId)}
      </Badge>
      <p className="mt-2 line-clamp-2 min-h-10 text-sm text-muted-foreground">
        {report.description}
      </p>
      <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <Building2 className="size-3.5 shrink-0" />
          <dt className="sr-only">Company</dt>
          <dd className="truncate">{p.companyName(report.companyId)}</dd>
        </div>
        <div className="flex items-center gap-1.5">
          <Network className="size-3.5 shrink-0" />
          <dt className="sr-only">Business unit</dt>
          <dd className="truncate">
            {report.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") ||
              "No business unit"}
          </dd>
        </div>
      </dl>
      <Button asChild size="sm" className="mt-4 w-full">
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
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {reports.map((r) => (
        <ReportCard key={r.id} report={r} />
      ))}
    </div>
  );
}
