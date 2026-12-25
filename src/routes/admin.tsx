import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2, FileBarChart, PlugZap, ShieldAlert, Users } from "lucide-react";
import { z } from "zod";

import { ReportsTab } from "@/components/admin/reports-tab";
import { ReportActivityTab } from "@/components/admin/report-activity-tab";
import { StructureTab } from "@/components/admin/structure-tab";
import { UserReportsTab } from "@/components/admin/user-reports-tab";
import { UsersTab } from "@/components/admin/users-tab";
import { PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { pageHead } from "@/lib/head";

const TABS = ["reports", "users", "assignments", "structure", "activity"];

export const Route = createFileRoute("/admin")({
  validateSearch: z.object({ tab: z.string().optional() }),
  head: () => pageHead("Administration", "Manage reports, users, companies and business units."),
  component: AdminPage,
});

function AdminPage() {
  const { isAdmin, reports, users, companies, businessUnits, categories } = usePortal();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const current = tab && TABS.includes(tab) ? tab : "reports";

  if (!isAdmin) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center" role="alert">
        <ShieldAlert className="mx-auto size-10 text-destructive" />
        <h1 className="mt-4 text-xl font-semibold text-foreground">Administrators only</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your role does not have access to Administration.
        </p>
        <Button asChild className="mt-6">
          <Link to="/">Go to Home</Link>
        </Button>
      </div>
    );
  }

  const activeReports = reports.filter((r) => r.active).length;
  const inactiveReports = reports.length - activeReports;
  const connectedReports = reports.filter(
    (r) => (r.workspaceId && r.powerBiReportId) || r.publicEmbedUrl,
  ).length;
  const activeUsers = users.filter((u) => u.isActive).length;

  return (
    <div>
      <PageHeader
        title="Administration"
        description="Manage reports, user access, companies, categories and business units."
      />

      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-3.5 shadow-(--shadow-card)">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <FileBarChart className="size-3.5 text-primary" />
            Active reports
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
            {activeReports}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
            {inactiveReports > 0 ? `${inactiveReports} inactive` : `${reports.length} total`}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-3.5 shadow-(--shadow-card)">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <PlugZap className="size-3.5 text-primary" />
            Embed connected
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
            {connectedReports}
            <span className="text-base font-normal text-muted-foreground"> / {reports.length}</span>
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
            {reports.length - connectedReports === 0
              ? "All reports linked"
              : `${reports.length - connectedReports} awaiting IDs`}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-3.5 shadow-(--shadow-card)">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Users className="size-3.5 text-primary" />
            Active users
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
            {activeUsers}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
            {users.length} total accounts
          </p>
        </div>

        <div className="rounded-xl border bg-card p-3.5 shadow-(--shadow-card)">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Building2 className="size-3.5 text-primary" />
            Structure
          </div>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
            {companies.length}
            <span className="ml-1 text-sm font-normal text-muted-foreground">
              {companies.length === 1 ? "company" : "companies"}
            </span>
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
            {businessUnits.length} units · {categories.length} categories
          </p>
        </div>
      </div>

      <Tabs
        value={current}
        onValueChange={(v) => navigate({ to: ".", replace: true, search: { tab: v } })}
      >
        <TabsList className="no-scrollbar flex h-auto w-full justify-start gap-1 overflow-x-auto p-1 sm:inline-flex sm:w-auto">
          <TabsTrigger
            value="reports"
            className="min-h-[38px] shrink-0 whitespace-nowrap px-3.5 sm:min-h-[32px] sm:px-3"
          >
            Reports
          </TabsTrigger>
          <TabsTrigger
            value="users"
            className="min-h-[38px] shrink-0 whitespace-nowrap px-3.5 sm:min-h-[32px] sm:px-3"
          >
            Users &amp; Roles
          </TabsTrigger>
          <TabsTrigger
            value="assignments"
            className="min-h-[38px] shrink-0 whitespace-nowrap px-3.5 sm:min-h-[32px] sm:px-3"
          >
            User Reports
          </TabsTrigger>
          <TabsTrigger
            value="structure"
            className="min-h-[38px] shrink-0 whitespace-nowrap px-3.5 sm:min-h-[32px] sm:px-3"
          >
            Companies &amp; Units
          </TabsTrigger>
          <TabsTrigger
            value="activity"
            className="min-h-[38px] shrink-0 whitespace-nowrap px-3.5 sm:min-h-[32px] sm:px-3"
          >
            Activity
          </TabsTrigger>
        </TabsList>
        <TabsContent value="reports" className="mt-4">
          <ReportsTab />
        </TabsContent>
        <TabsContent value="users" className="mt-4">
          <UsersTab />
        </TabsContent>
        <TabsContent value="assignments" className="mt-4">
          <UserReportsTab />
        </TabsContent>
        <TabsContent value="structure" className="mt-4">
          <StructureTab />
        </TabsContent>
        <TabsContent value="activity" className="mt-4">
          <ReportActivityTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
