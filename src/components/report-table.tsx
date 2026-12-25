import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronRight, Star } from "lucide-react";

import { usePortal } from "@/components/portal-provider";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { categoryTone, reportIcon } from "@/lib/category-icons";
import { formatDisplayDate } from "@/lib/format-date";
import type { Report } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

/**
 * Compact list view of reports:
 * - Mobile (`< md`): stacked interactive tap-list rows with zero horizontal scrolling.
 * - Desktop (`md+`): crisp full data table.
 */
export function ReportTable({ reports }: { reports: Report[] }) {
  const p = usePortal();

  return (
    <>
      {/* Mobile tap-list */}
      <div className="divide-y overflow-hidden rounded-xl border bg-card shadow-(--shadow-card) md:hidden">
        {reports.map((r) => {
          const Icon = reportIcon(r);
          const tone = categoryTone(r.categoryId);
          const favourite = p.favouriteIds.includes(r.id);
          return (
            <div
              key={r.id}
              className="flex items-center gap-1 pr-1.5"
              data-testid="report-row-mobile"
            >
              <Link
                to="/reports/$reportId"
                params={{ reportId: r.id }}
                className="flex min-h-[68px] min-w-0 flex-1 items-center gap-3 px-3.5 py-3 transition-colors active:bg-muted/60"
              >
                <div
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-lg",
                    tone.badge,
                  )}
                >
                  <Icon className="size-4.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-foreground">{r.name}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {p.categoryName(r.categoryId)} · {p.companyName(r.companyId)}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] tabular-nums text-muted-foreground/80">
                    {r.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") || "No unit"}{" "}
                    · {formatDisplayDate(r.addedAt)}
                  </p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground/70" />
              </Link>
              <Button
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 rounded-full"
                aria-pressed={favourite}
                aria-label={
                  favourite ? `Remove ${r.name} from favourites` : `Add ${r.name} to favourites`
                }
                onClick={() => p.toggleFavourite(r.id)}
              >
                <Star
                  className={cn(
                    "size-4.5",
                    favourite ? "fill-primary text-primary" : "text-muted-foreground",
                  )}
                />
              </Button>
            </div>
          );
        })}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-lg border bg-card shadow-(--shadow-card) md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <span className="sr-only">Favourite</span>
              </TableHead>
              <TableHead>Report</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Business unit</TableHead>
              <TableHead>Added</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Open</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reports.map((r) => {
              const Icon = reportIcon(r);
              const tone = categoryTone(r.categoryId);
              const favourite = p.favouriteIds.includes(r.id);
              return (
                <TableRow key={r.id} data-testid="report-row">
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-pressed={favourite}
                      aria-label={
                        favourite
                          ? `Remove ${r.name} from favourites`
                          : `Add ${r.name} to favourites`
                      }
                      onClick={() => p.toggleFavourite(r.id)}
                    >
                      <Star
                        className={cn(
                          "size-4",
                          favourite ? "fill-primary text-primary" : "text-muted-foreground",
                        )}
                      />
                    </Button>
                  </TableCell>
                  <TableCell className="min-w-56">
                    <Link
                      to="/reports/$reportId"
                      params={{ reportId: r.id }}
                      className="font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {r.name}
                    </Link>
                    <p className="line-clamp-1 text-xs text-muted-foreground">{r.description}</p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="inline-flex items-center gap-2 text-sm">
                      <span
                        className={cn(
                          "flex size-6 shrink-0 items-center justify-center rounded-md",
                          tone.badge,
                        )}
                      >
                        <Icon className="size-3.5" />
                      </span>
                      {p.categoryName(r.categoryId)}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {p.companyName(r.companyId)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {r.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") || "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                    {formatDisplayDate(r.addedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild size="sm" variant="outline">
                      <Link to="/reports/$reportId" params={{ reportId: r.id }}>
                        Open
                        <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
