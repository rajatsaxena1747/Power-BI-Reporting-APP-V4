import { createFileRoute, Link } from "@tanstack/react-router";
import { LayoutGrid, List, Search, Tv } from "lucide-react";
import { useState } from "react";

import { EmptyState, PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { ReportGrid } from "@/components/report-card";
import { ReportTable } from "@/components/report-table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { pageHead } from "@/lib/head";
import { searchReports } from "@/lib/portal-data";

export const Route = createFileRoute("/favourites")({
  head: () => pageHead("Favourites", "Power BI reports you have marked as favourites."),
  component: Favourites,
});

function Favourites() {
  const p = usePortal();
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"cards" | "list">("cards");

  const reports = p.favouriteIds.flatMap(
    (id) => p.accessibleReports.find((r) => r.id === id) ?? [],
  );
  const filtered = searchReports(reports, query.trim());

  return (
    <div>
      <PageHeader
        title="Favourites"
        description="Reports you have starred, across all companies."
        {...(reports.length
          ? {
              actions: (
                <Button asChild variant="outline" size="sm" className="h-9">
                  <Link to="/slideshow" search={{ source: "favourites", autostart: "1" }}>
                    <Tv className="size-4" />
                    TV mode
                  </Link>
                </Button>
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
                aria-label="Search favourites"
                placeholder="Search favourites"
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
              title="No matching favourites"
              hint={`No starred reports match "${query.trim()}".`}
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
          title="No favourites yet"
          hint="Select the star on any report to keep it here."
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
