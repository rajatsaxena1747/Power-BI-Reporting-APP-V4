import { Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { ArrowRight, Star } from "lucide-react";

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
import { categoryIcon } from "@/lib/category-icons";
import type { Report } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

/** Compact list view of reports: one row per report with the same actions as the cards. */
export function ReportTable({ reports }: { reports: Report[] }) {
  const p = usePortal();
  return (
    <div className="overflow-x-auto rounded-lg border bg-card shadow-(--shadow-card)">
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
            const Icon = categoryIcon(r.categoryId);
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
                      favourite ? `Remove ${r.name} from favourites` : `Add ${r.name} to favourites`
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
                  <span className="inline-flex items-center gap-1.5 text-sm">
                    <Icon className="size-4 text-primary" />
                    {p.categoryName(r.categoryId)}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {p.companyName(r.companyId)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {r.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") || "—"}
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {format(parseISO(r.addedAt), "d MMM yyyy")}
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
  );
}
