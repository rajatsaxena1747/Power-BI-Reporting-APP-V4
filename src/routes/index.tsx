import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  ChevronRight,
  Clock,
  FileBarChart,
  Network,
  Pin,
  Sparkles,
  Star,
} from "lucide-react";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { PWAInstallBanner } from "@/components/pwa-install";
import { ReportGrid } from "@/components/report-card";
import { Button } from "@/components/ui/button";
import { categoryTone, reportIcon } from "@/lib/category-icons";
import { formatDisplayDate } from "@/lib/format-date";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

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
    <section className="mt-6 sm:mt-7">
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

function CompactEmptyHint({ icon, title, hint }: { icon: ReactNode; title: string; hint: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed bg-muted/35 px-4 py-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground shadow-xs">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{hint}</p>
      </div>
    </div>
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
  const pinnedReport = p.defaultReportId
    ? p.accessibleReports.find((r) => r.id === p.defaultReportId)
    : undefined;
  const PinnedIcon = pinnedReport ? reportIcon(pinnedReport) : FileBarChart;
  const populatedCategories = p.categories
    .map((c) => ({
      ...c,
      count: p.scopedReports.filter((r) => r.categoryId === c.id).length,
    }))
    .filter((c) => c.count > 0);
  const bothPersonalEmpty = recent.length === 0 && favourites.length === 0;

  return (
    <div>
      <PWAInstallBanner />
      <div className="relative overflow-hidden rounded-xl border border-l-4 border-l-primary bg-gradient-to-br from-card via-card to-accent/45 p-4 shadow-(--shadow-card) sm:p-6">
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
          value={latest ? formatDisplayDate(latest.addedAt) : "—"}
          tabular
        />
      </div>

      {pinnedReport ? (
        <Link
          to="/reports/$reportId"
          params={{ reportId: pinnedReport.id }}
          className="group mt-4 flex flex-col gap-3 rounded-xl border border-primary/25 bg-card p-4 shadow-(--shadow-card) transition-colors hover:border-primary/55 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-lg",
                categoryTone(pinnedReport.categoryId).badge,
              )}
            >
              <PinnedIcon className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                <Pin className="size-3" />
                Pinned home report
              </p>
              <p className="truncate text-base font-semibold text-foreground">
                {pinnedReport.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {p.categoryName(pinnedReport.categoryId)} · {p.companyName(pinnedReport.companyId)}
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary transition-transform group-hover:translate-x-0.5">
            Open report
            <ArrowRight className="size-4" />
          </span>
        </Link>
      ) : null}

      {populatedCategories.length > 0 ? (
        <div className="no-scrollbar -mx-4 mt-4 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
          <span className="shrink-0 text-xs font-medium text-muted-foreground">Jump to:</span>
          {populatedCategories.map((c) => (
            <Link
              key={c.id}
              to="/reports"
              search={{ category: c.id }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent/50"
            >
              <span
                aria-hidden="true"
                className={cn("size-2 shrink-0 rounded-full", categoryTone(c.id).dot)}
              />
              {c.name}
              <span className="tabular-nums text-muted-foreground">{c.count}</span>
            </Link>
          ))}
        </div>
      ) : null}

      {bothPersonalEmpty ? (
        <div className="mt-5 grid gap-2.5 sm:grid-cols-2 sm:gap-3">
          <CompactEmptyHint
            icon={<Clock className="size-4" />}
            title="No reports viewed yet"
            hint="Reports you open will show up here for quick return."
          />
          <CompactEmptyHint
            icon={<Star className="size-4" />}
            title="No favourites pinned yet"
            hint="Tap the star on any report card to keep it handy."
          />
        </div>
      ) : (
        <>
          {recent.length > 0 ? (
            <Section
              icon={<Clock className="size-4" />}
              title="Recently viewed"
              viewAllTo="/recent"
              showViewAll
            >
              <ReportGrid reports={recent} />
            </Section>
          ) : null}
          {favourites.length > 0 ? (
            <Section
              icon={<Star className="size-4" />}
              title="Favourite reports"
              viewAllTo="/favourites"
              showViewAll
            >
              <ReportGrid reports={favourites} />
            </Section>
          ) : null}
        </>
      )}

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

      {!bothPersonalEmpty && (recent.length === 0 || favourites.length === 0) ? (
        <div className="mt-6 grid gap-2.5 sm:max-w-md">
          {recent.length === 0 ? (
            <CompactEmptyHint
              icon={<Clock className="size-4" />}
              title="No reports viewed yet"
              hint="Reports you open will show up here."
            />
          ) : null}
          {favourites.length === 0 ? (
            <CompactEmptyHint
              icon={<Star className="size-4" />}
              title="No favourites pinned yet"
              hint="Tap the star on any report card to keep it here."
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
