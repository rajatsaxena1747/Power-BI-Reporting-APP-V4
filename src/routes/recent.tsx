import { createFileRoute } from "@tanstack/react-router";

import { EmptyState, PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { ReportGrid } from "@/components/report-card";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/recent")({
  head: () => pageHead("Recently Viewed", "Power BI reports you opened most recently."),
  component: Recent,
});

function Recent() {
  const p = usePortal();
  const reports = p.recentIds.flatMap((id) => p.accessibleReports.find((r) => r.id === id) ?? []);
  return (
    <div>
      <PageHeader title="Recently Viewed" description="Reports you opened, most recent first." />
      {reports.length ? (
        <ReportGrid reports={reports} />
      ) : (
        <EmptyState title="No reports viewed yet" hint="Reports you open will appear here." />
      )}
    </div>
  );
}
