import { createFileRoute } from "@tanstack/react-router";

import { EmptyState, PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { ReportGrid } from "@/components/report-card";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/favourites")({
  head: () => pageHead("Favourites", "Power BI reports you have marked as favourites."),
  component: Favourites,
});

function Favourites() {
  const p = usePortal();
  const reports = p.favouriteIds.flatMap(
    (id) => p.accessibleReports.find((r) => r.id === id) ?? [],
  );
  return (
    <div>
      <PageHeader
        title="Favourites"
        description="Reports you have starred, across all companies."
      />
      {reports.length ? (
        <ReportGrid reports={reports} />
      ) : (
        <EmptyState
          title="No favourites yet"
          hint="Select the star on any report to keep it here."
        />
      )}
    </div>
  );
}
