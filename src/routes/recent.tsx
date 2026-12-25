import { createFileRoute, Link } from "@tanstack/react-router";
import { LayoutGrid, List, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState, PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { ReportGrid } from "@/components/report-card";
import { ReportTable } from "@/components/report-table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { pageHead } from "@/lib/head";
import { searchReports } from "@/lib/portal-data";

export const Route = createFileRoute("/recent")({
  head: () => pageHead("Recently Viewed", "Power BI reports you opened most recently."),
  component: Recent,
});

function Recent() {
  const p = usePortal();
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"cards" | "list">("cards");

  const reports = p.recentIds.flatMap((id) => p.accessibleReports.find((r) => r.id === id) ?? []);
  const filtered = searchReports(reports, query.trim());

  const handleClearHistory = () => {
    p.clearRecent();
    setQuery("");
    toast.success("Viewing history cleared");
  };

  return (
    <div>
      <PageHeader
        title="Recently Viewed"
        description="Reports you opened, most recent first."
        {...(reports.length
          ? {
              actions: (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9">
                      <Trash2 className="size-4" />
                      Clear history
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Clear viewing history?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This removes your recently viewed report list from this account. Your
                        starred favourites and report access will not be affected.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={handleClearHistory}>
                        Clear history
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ),
            }
          : {})}
      />
      {reports.length ? (
        <>
          <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-2">
            <div className="relative min-w-0 w-full sm:max-w-xs sm:flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search recently viewed"
                placeholder="Search recently viewed"
                className="h-11 pl-9 text-base sm:h-9 sm:text-sm"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 sm:ml-auto">
              <p className="text-sm tabular-nums text-muted-foreground" aria-live="polite">
                {filtered.length} {filtered.length === 1 ? "report" : "reports"}
              </p>
              <ToggleGroup
                type="single"
                variant="outline"
                aria-label="Layout"
                className="ml-auto shrink-0 sm:ml-0"
                value={view}
                onValueChange={(v) => {
                  if (v === "cards" || v === "list") setView(v);
                }}
              >
                <ToggleGroupItem
                  value="cards"
                  aria-label="Card view"
                  className="size-10 sm:h-9 sm:w-9"
                >
                  <LayoutGrid className="size-4" />
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="list"
                  aria-label="List view"
                  className="size-10 sm:h-9 sm:w-9"
                >
                  <List className="size-4" />
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </div>

          {filtered.length ? (
            view === "list" ? (
              <ReportTable reports={filtered} />
            ) : (
              <ReportGrid reports={filtered} />
            )
          ) : (
            <EmptyState
              title="No matching reports"
              hint={`No recently viewed reports match "${query.trim()}".`}
              action={
                <Button variant="outline" size="sm" onClick={() => setQuery("")}>
                  Clear search
                </Button>
              }
            />
          )}
        </>
      ) : (
        <EmptyState
          title="No reports viewed yet"
          hint="Reports you open will appear here."
          action={
            <Button asChild size="sm">
              <Link to="/reports">Browse reports</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
