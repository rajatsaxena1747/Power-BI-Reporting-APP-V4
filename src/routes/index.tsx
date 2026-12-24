import { createFileRoute, Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import {
  Building2,
  ChevronRight,
  Clock,
  FileBarChart,
  Network,
  Sparkles,
  Star,
} from "lucide-react";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { PWAInstallBanner } from "@/components/pwa-install";
import { ReportGrid } from "@/components/report-card";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead("Home", "Your Power BI reports, favourites and recently viewed reports in one place."),
  component: Home,
});

function Stat({
  icon,
  label,
  value,
  tabular,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tabular?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-3.5 shadow-(--shadow-card) sm:flex-row sm:items-center sm:gap-3 sm:p-4">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground sm:size-10">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">{label}</p>
        <p
          className={`mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-foreground sm:mt-0 sm:text-base ${tabular ? "tabular-nums" : ""}`}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

function Section({
  icon,
  title,
  viewAllTo,
  showViewAll,
  children,
}: {
  icon: ReactNode;
  title: string;
  viewAllTo?: "/recent" | "/favourites" | "/reports";
  showViewAll?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="mt-6 sm:mt-8">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-foreground sm:text-base">
          <span className="text-primary">{icon}</span>
          {title}
        </h2>
        {viewAllTo && showViewAll ? (
          <Link
            to={viewAllTo}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-0.5 whitespace-nowrap text-xs font-medium text-primary hover:underline"
          >
            View all
            <ChevronRight className="size-3.5" />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Home() {
  const p = usePortal();
  const firstName = p.currentUserName.split(" ")[0] ?? p.currentUserName;
  const byId = new Map(p.scopedReports.map((r) => [r.id, r]));
  const recent = p.recentIds.flatMap((id) => byId.get(id) ?? []).slice(0, 4);
  const favourites = p.favouriteIds.flatMap((id) => byId.get(id) ?? []).slice(0, 4);
  const newest = [...p.scopedReports]
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt))
    .slice(0, 4);
  const latest = newest[0];

  return (
    <div>
      <PWAInstallBanner />
      <div className="rounded-xl border bg-card p-4 shadow-(--shadow-card) sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="min-w-0">
            <p className="text-xs font-medium text-primary sm:text-sm">{p.currentRole}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground sm:mt-2">
              Open your Power BI reports for the selected company and business unit.
            </p>
          </div>
          <Button asChild className="h-11 w-full sm:h-10 sm:w-auto">
            <Link to="/reports">
              <FileBarChart className="size-4" />
              Browse all reports
            </Link>
          </Button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:mt-4 sm:gap-4 xl:grid-cols-4">
        <Stat
          icon={<Building2 className="size-4.5 sm:size-5" />}
          label="Company"
          value={p.companyName(p.selectedCompanyId)}
        />
        <Stat
          icon={<Network className="size-4.5 sm:size-5" />}
          label="Business unit"
          value={p.businessUnitName(p.selectedBusinessUnitId)}
        />
        <Stat
          icon={<FileBarChart className="size-4.5 sm:size-5" />}
          label="Available reports"
          value={String(p.scopedReports.length)}
          tabular
        />
        <Stat
          icon={<Sparkles className="size-4.5 sm:size-5" />}
          label="Latest added"
          value={latest ? format(parseISO(latest.addedAt), "d MMM yyyy") : "—"}
          tabular
        />
      </div>

      <Section
        icon={<Clock className="size-4" />}
        title="Recently viewed"
        viewAllTo="/recent"
        showViewAll={recent.length > 0}
      >
        {recent.length ? (
          <ReportGrid reports={recent} />
        ) : (
          <EmptyState title="No reports viewed yet" hint="Reports you open will appear here." />
        )}
      </Section>

      <Section
        icon={<Star className="size-4" />}
        title="Favourite reports"
        viewAllTo="/favourites"
        showViewAll={favourites.length > 0}
      >
        {favourites.length ? (
          <ReportGrid reports={favourites} />
        ) : (
          <EmptyState
            title="No favourites yet"
            hint="Select the star on any report to keep it here."
          />
        )}
      </Section>

      <Section
        icon={<Sparkles className="size-4" />}
        title="Recently added"
        viewAllTo="/reports"
        showViewAll={newest.length > 0}
      >
        {newest.length ? (
          <ReportGrid reports={newest} />
        ) : (
          <EmptyState title="No reports available for this selection" />
        )}
      </Section>
    </div>
  );
}
