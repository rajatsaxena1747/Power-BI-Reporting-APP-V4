import { Link } from "@tanstack/react-router";
import { Download, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { usePortal } from "@/components/portal-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { accessibleForUser } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

type AssignmentFilter = "all" | "custom" | "role" | "inactive";

function csvCell(value: string | number): string {
  const text = String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

export function UserReportsTab() {
  const p = usePortal();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<AssignmentFilter>("all");

  const rows = useMemo(() => {
    return [...p.users]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((user) => {
        const assignedReports = accessibleForUser(p.reports, user).sort((a, b) =>
          a.name.localeCompare(b.name),
        );
        const isCustom =
          user.role !== "Super Administrator" &&
          user.role !== "Company Administrator" &&
          user.reportIds.length > 0;
        const accessLabel = !user.isActive ? "Inactive" : isCustom ? "Custom assigned" : "By role";
        const companies =
          user.role === "Super Administrator"
            ? "All companies"
            : user.companyIds.map((id) => p.companyName(id)).join(", ") || "—";
        const units =
          user.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") || "All units";
        return {
          user,
          assignedReports,
          isCustom,
          accessLabel,
          companies,
          units,
        };
      });
  }, [p]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return rows.filter((row) => {
      if (filter === "custom" && (!row.user.isActive || !row.isCustom)) return false;
      if (filter === "role" && (!row.user.isActive || row.isCustom)) return false;
      if (filter === "inactive" && row.user.isActive) return false;
      if (!term) return true;
      const reportText = row.assignedReports.map((r) => r.name).join(" ");
      return `${row.user.name} ${row.user.email} ${row.user.role} ${row.companies} ${reportText}`
        .toLocaleLowerCase()
        .includes(term);
    });
  }, [rows, search, filter]);

  const totalAssignments = filteredRows.reduce((sum, row) => sum + row.assignedReports.length, 0);

  const exportCsv = () => {
    const header = [
      "User",
      "Email",
      "Role",
      "Status",
      "Access",
      "Report Count",
      "Assigned Reports",
    ];
    const lines = filteredRows.map((row) =>
      [
        row.user.name,
        row.user.email,
        row.user.role,
        row.user.isActive ? "Active" : "Inactive",
        row.accessLabel,
        row.assignedReports.length,
        row.assignedReports.map((r) => r.name).join(", "),
      ]
        .map(csvCell)
        .join(","),
    );
    const blob = new Blob([[header.map(csvCell).join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `user-report-assignments-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <p className="text-sm tabular-nums text-muted-foreground">
          {filteredRows.length} {filteredRows.length === 1 ? "user" : "users"} · {totalAssignments}{" "}
          {totalAssignments === 1 ? "report assignment" : "report assignments"}
        </p>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <div className="relative min-w-0 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user or report"
              aria-label="Search users or assigned reports"
              className="h-10 pl-9 text-base sm:h-9 sm:text-sm"
            />
          </div>
          <div className="flex gap-2">
            <Select value={filter} onValueChange={(v) => setFilter(v as AssignmentFilter)}>
              <SelectTrigger
                aria-label="Filter users by access type"
                className="h-10 min-w-0 flex-1 sm:h-9 sm:w-44 sm:flex-none"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="min-h-[40px] sm:min-h-[32px]">
                  All users
                </SelectItem>
                <SelectItem value="custom" className="min-h-[40px] sm:min-h-[32px]">
                  Custom assigned
                </SelectItem>
                <SelectItem value="role" className="min-h-[40px] sm:min-h-[32px]">
                  By role
                </SelectItem>
                <SelectItem value="inactive" className="min-h-[40px] sm:min-h-[32px]">
                  Inactive users
                </SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              className="h-10 shrink-0 sm:h-9"
              disabled={filteredRows.length === 0}
              onClick={exportCsv}
            >
              <Download className="size-4" />
              Export CSV
            </Button>
          </div>
        </div>
      </div>

      {/* Mobile card view */}
      <div className="space-y-3 md:hidden">
        {filteredRows.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-muted/40 px-5 py-8 text-center text-sm text-muted-foreground">
            No users match your filter.
          </div>
        ) : (
          filteredRows.map(({ user, assignedReports, isCustom, accessLabel, companies }) => (
            <article
              key={user.id}
              className="rounded-xl border bg-card p-3.5 shadow-(--shadow-card)"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-foreground">{user.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    {user.role} ·{" "}
                    <span
                      className={cn(
                        !user.isActive
                          ? "text-muted-foreground"
                          : isCustom
                            ? "font-medium text-primary"
                            : "text-foreground/80",
                      )}
                    >
                      {accessLabel}
                    </span>
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground/80">
                    {companies}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-semibold leading-none tabular-nums text-foreground">
                    {assignedReports.length}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {assignedReports.length === 1 ? "report" : "reports"}
                  </p>
                </div>
              </div>
              <div className="mt-3 border-t pt-2.5 text-sm leading-relaxed text-foreground">
                {assignedReports.length ? (
                  <p>
                    {assignedReports.map((report, index) => (
                      <span key={report.id}>
                        <Link
                          to="/reports/$reportId"
                          params={{ reportId: report.id }}
                          className="hover:text-primary hover:underline"
                        >
                          {report.name}
                        </Link>
                        {index < assignedReports.length - 1 ? (
                          <span className="text-muted-foreground">, </span>
                        ) : null}
                      </span>
                    ))}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {user.isActive ? "No active reports assigned." : "Account is inactive."}
                  </p>
                )}
              </div>
            </article>
          ))
        )}
      </div>

      {/* Desktop table view */}
      <div className="hidden overflow-x-auto rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[220px]">User</TableHead>
              <TableHead className="w-[180px]">Role &amp; scope</TableHead>
              <TableHead className="w-[130px]">Access</TableHead>
              <TableHead className="w-[76px] text-right">Count</TableHead>
              <TableHead>Assigned reports</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                  No users match your filter.
                </TableCell>
              </TableRow>
            ) : (
              filteredRows.map(
                ({ user, assignedReports, isCustom, accessLabel, companies, units }) => (
                  <TableRow key={user.id} className="align-top">
                    <TableCell>
                      <p className="font-medium text-foreground">{user.name}</p>
                      <p className="text-xs text-muted-foreground">{user.email}</p>
                    </TableCell>
                    <TableCell>
                      <p className="text-sm text-foreground">{user.role}</p>
                      <p className="text-xs text-muted-foreground">
                        {companies} · {units}
                      </p>
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "whitespace-nowrap text-xs font-medium",
                          !user.isActive
                            ? "text-muted-foreground"
                            : isCustom
                              ? "text-primary"
                              : "text-foreground/80",
                        )}
                      >
                        {accessLabel}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-foreground">
                      {assignedReports.length}
                    </TableCell>
                    <TableCell className="text-sm leading-relaxed text-foreground">
                      {assignedReports.length ? (
                        assignedReports.map((report, index) => (
                          <span key={report.id}>
                            <Link
                              to="/reports/$reportId"
                              params={{ reportId: report.id }}
                              className="hover:text-primary hover:underline"
                            >
                              {report.name}
                            </Link>
                            {index < assignedReports.length - 1 ? (
                              <span className="text-muted-foreground">, </span>
                            ) : null}
                          </span>
                        ))
                      ) : (
                        <span className="text-muted-foreground">
                          {user.isActive ? "No active reports assigned" : "Account is inactive"}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ),
              )
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
