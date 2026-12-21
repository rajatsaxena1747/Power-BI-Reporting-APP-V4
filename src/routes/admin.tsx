import { createFileRoute, Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { z } from "zod";

import { ReportsTab } from "@/components/admin/reports-tab";
import { ReportActivityTab } from "@/components/admin/report-activity-tab";
import { StructureTab } from "@/components/admin/structure-tab";
import { UsersTab } from "@/components/admin/users-tab";
import { PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { pageHead } from "@/lib/head";

const TABS = ["reports", "users", "structure", "activity"];

export const Route = createFileRoute("/admin")({
  validateSearch: z.object({ tab: z.string().optional() }),
  head: () => pageHead("Administration", "Manage reports, users, companies and business units."),
  component: AdminPage,
});

function AdminPage() {
  const { isAdmin } = usePortal();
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

  return (
    <div>
      <PageHeader
        title="Administration"
        description="Manage reports, user access, companies and business units."
      />
      <Tabs
        value={current}
        onValueChange={(v) => navigate({ to: ".", replace: true, search: { tab: v } })}
      >
        <TabsList>
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="users">Users &amp; Roles</TabsTrigger>
          <TabsTrigger value="structure">Companies &amp; Business Units</TabsTrigger>
          <TabsTrigger value="activity">Report Activity</TabsTrigger>
        </TabsList>
        <TabsContent value="reports" className="mt-4">
          <ReportsTab />
        </TabsContent>
        <TabsContent value="users" className="mt-4">
          <UsersTab />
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
