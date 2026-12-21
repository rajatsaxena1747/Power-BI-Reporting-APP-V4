import { createFileRoute, Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { Building2, Clock, FileBarChart, Network, Sparkles, Star } from "lucide-react";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { ReportGrid } from "@/components/report-card";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead("Home", "Your Power BI reports, favourites and recently viewed reports in one place."),
  component: Home,
});

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card p-4 shadow-(--shadow-card)">
      <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="line-clamp-2 text-base font-semibold leading-snug text-foreground">{value}</p>
      </div>
    </div>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
        <span className="text-primary">{icon}</span>
        {title}
      </h2>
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
      <div className="rounded-xl border bg-card p-6 shadow-(--shadow-card)">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-primary">{p.currentRole}</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground md:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Open your Power BI reports for the selected company and business unit.
            </p>
          </div>
          <Button asChild>
            <Link to="/reports">
              <FileBarChart className="size-4" />
              Browse all reports
            </Link>
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          icon={<Building2 className="size-5" />}
          label="Selected company"
          value={p.companyName(p.selectedCompanyId)}
        />
        <Stat
          icon={<Network className="size-5" />}
          label="Selected business unit"
          value={p.businessUnitName(p.selectedBusinessUnitId)}
        />
        <Stat
          icon={<FileBarChart className="size-5" />}
          label="Total available reports"
          value={String(p.scopedReports.length)}
        />
        <Stat
          icon={<Sparkles className="size-5" />}
          label="Latest report added"
          value={latest ? format(parseISO(latest.addedAt), "d MMM yyyy") : "—"}
        />
      </div>

      <Section icon={<Clock className="size-4" />} title="Recently viewed">
        {recent.length ? (
          <ReportGrid reports={recent} />
        ) : (
          <EmptyState title="No reports viewed yet" hint="Reports you open will appear here." />
        )}
      </Section>

      <Section icon={<Star className="size-4" />} title="Favourite reports">
        {favourites.length ? (
          <ReportGrid reports={favourites} />
        ) : (
          <EmptyState
            title="No favourites yet"
            hint="Select the star on any report to keep it here."
          />
        )}
      </Section>

      <Section icon={<Sparkles className="size-4" />} title="Recently added">
        {newest.length ? (
          <ReportGrid reports={newest} />
        ) : (
          <EmptyState title="No reports available for this selection" />
        )}
      </Section>
    </div>
  );
}
