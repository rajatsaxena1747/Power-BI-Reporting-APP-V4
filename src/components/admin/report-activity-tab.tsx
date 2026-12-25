import { BarChart3, Download, Eye, Loader2, RefreshCw, Trophy, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";

import { usePortal } from "@/components/portal-provider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import {
  REPORT_ACTIVITY_RANGES,
  type ReportActivityRange,
  type ReportViewAuditEntry,
} from "@/lib/portal-data";

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function truncateLabel(value: string, max = 24): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function ReportActivityTab() {
  const { getReportViewAudit } = usePortal();
  const [entries, setEntries] = useState<ReportViewAuditEntry[]>([]);
  const [loadedRange, setLoadedRange] = useState<ReportActivityRange | null>(null);
  const [range, setRange] = useState<ReportActivityRange>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const loadActivity = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const nextEntries = await getReportViewAudit(range);
      if (requestId === requestIdRef.current) {
        setEntries(nextEntries);
        setLoadedRange(range);
      }
    } catch (cause) {
      if (requestId === requestIdRef.current) {
        setError(cause instanceof Error ? cause.message : "Unable to load report activity.");
      }
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [getReportViewAudit, range]);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  const currentEntries = useMemo(
    () => (loadedRange === range ? entries : []),
    [entries, loadedRange, range],
  );
  const filteredEntries = useMemo(() => {
    if (loadedRange !== range) return [];
    const query = search.trim().toLocaleLowerCase();
    if (!query) return entries;
    return entries.filter((entry) =>
      `${entry.userName} ${entry.userEmail} ${entry.reportName}`
        .toLocaleLowerCase()
        .includes(query),
    );
  }, [entries, loadedRange, range, search]);

  const stats = useMemo(() => {
    const userIds = new Set<string>();
    const reportTotals = new Map<string, { reportId: string; name: string; opens: number }>();
    let totalViews = 0;

    for (const entry of currentEntries) {
      totalViews += entry.viewCount;
      userIds.add(entry.userId);
      const existing = reportTotals.get(entry.reportId);
      if (existing) {
        existing.opens += entry.viewCount;
      } else {
        reportTotals.set(entry.reportId, {
          reportId: entry.reportId,
          name: entry.reportName,
          opens: entry.viewCount,
        });
      }
    }

    const topReports = [...reportTotals.values()]
      .sort((a, b) => b.opens - a.opens || a.name.localeCompare(b.name))
      .slice(0, 6)
      .map((item) => ({
        ...item,
        label: truncateLabel(item.name),
      }));

    return {
      totalViews,
      activeUsers: userIds.size,
      reportsOpened: reportTotals.size,
      topReport: topReports[0] ?? null,
      topReports,
    };
  }, [currentEntries]);

  const rangeLabel = {
    week: "the last 7 days",
    month: "the last 30 days",
    quarter: "the last 90 days",
    all: "all time",
  }[range];

  const handleExportCsv = () => {
    if (filteredEntries.length === 0) return;
    const header = ["User Name", "User Email", "Report", "Opens", "Last Opened"];
    const rows = filteredEntries.map((entry) => [
      escapeCsvCell(entry.userName),
      escapeCsvCell(entry.userEmail),
      escapeCsvCell(entry.reportName),
      escapeCsvCell(entry.viewCount),
      escapeCsvCell(new Date(entry.lastViewedAt).toISOString()),
    ]);
    const csv = [header.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `report-activity-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredEntries.length} activity rows`);
  };

  const emptyMessage =
    loading && currentEntries.length === 0
      ? "Loading report activity…"
      : error && currentEntries.length === 0
        ? "Report activity is unavailable."
        : currentEntries.length
          ? "No activity matches your search."
          : "No report views recorded yet.";

  const chartHeight = Math.max(180, stats.topReports.length * 40 + 24);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <p className="text-sm tabular-nums text-muted-foreground">
          {loadedRange !== range
            ? "Loading report activity…"
            : `${stats.totalViews} authorized report opens in ${rangeLabel} across ${currentEntries.length} user/report pairs.`}
        </p>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
          <div className="flex flex-wrap gap-2">
            <Select
              value={range}
              onValueChange={(value) => {
                const nextRange = REPORT_ACTIVITY_RANGES.find((candidate) => candidate === value);
                if (nextRange) setRange(nextRange);
              }}
            >
              <SelectTrigger
                aria-label="Filter report activity by time"
                className="h-10 min-w-0 flex-1 sm:h-9 sm:w-40 sm:flex-none"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="week" className="min-h-[40px] sm:min-h-[32px]">
                  Last week
                </SelectItem>
                <SelectItem value="month" className="min-h-[40px] sm:min-h-[32px]">
                  Last month
                </SelectItem>
                <SelectItem value="quarter" className="min-h-[40px] sm:min-h-[32px]">
                  Last quarter
                </SelectItem>
                <SelectItem value="all" className="min-h-[40px] sm:min-h-[32px]">
                  All time
                </SelectItem>
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              className="h-10 shrink-0 sm:h-9"
              onClick={() => void loadActivity()}
              disabled={loading}
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              Refresh
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-10 shrink-0 sm:h-9"
              onClick={handleExportCsv}
              disabled={filteredEntries.length === 0}
            >
              <Download className="size-4" />
              Export CSV
            </Button>
          </div>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search users or reports"
            aria-label="Search report activity"
            className="h-10 text-base sm:h-9 sm:w-60 sm:text-sm"
          />
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Could not load report activity</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loadedRange === range && currentEntries.length > 0 ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <div className="rounded-xl border bg-card p-3.5 shadow-(--shadow-card)">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Eye className="size-3.5 text-primary" />
                Total opens
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {stats.totalViews}
              </p>
            </div>
            <div className="rounded-xl border bg-card p-3.5 shadow-(--shadow-card)">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Users className="size-3.5 text-primary" />
                Active users
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {stats.activeUsers}
              </p>
            </div>
            <div className="rounded-xl border bg-card p-3.5 shadow-(--shadow-card)">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <BarChart3 className="size-3.5 text-primary" />
                Reports opened
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-foreground">
                {stats.reportsOpened}
              </p>
            </div>
            <div className="rounded-xl border bg-card p-3.5 shadow-(--shadow-card)">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Trophy className="size-3.5 text-primary" />
                Most viewed
              </div>
              <p
                className="mt-1.5 truncate text-sm font-semibold text-foreground sm:text-base"
                title={stats.topReport?.name}
              >
                {stats.topReport ? stats.topReport.name : "—"}
              </p>
              {stats.topReport ? (
                <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                  {stats.topReport.opens} {stats.topReport.opens === 1 ? "open" : "opens"}
                </p>
              ) : null}
            </div>
          </div>

          {stats.topReports.length > 0 ? (
            <div className="rounded-xl border bg-card p-4 shadow-(--shadow-card)">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">Most viewed reports</h3>
                <span className="text-xs text-muted-foreground">Top {stats.topReports.length}</span>
              </div>
              <div style={{ height: chartHeight }} className="w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.topReports}
                    layout="vertical"
                    margin={{ top: 4, right: 24, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke="var(--border)"
                    />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={150}
                      tick={{ fill: "var(--foreground)", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: "var(--muted)", opacity: 0.4 }}
                      contentStyle={{
                        backgroundColor: "var(--popover)",
                        borderColor: "var(--border)",
                        borderRadius: "8px",
                        color: "var(--popover-foreground)",
                        fontSize: "12px",
                      }}
                      formatter={(value: number) => [value, value === 1 ? "Open" : "Opens"]}
                      labelFormatter={(_label, payload) => {
                        const row = payload?.[0]?.payload as { name?: string } | undefined;
                        return row?.name ?? "";
                      }}
                    />
                    <Bar
                      dataKey="opens"
                      fill="var(--chart-1)"
                      radius={[0, 6, 6, 0]}
                      maxBarSize={28}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {range !== "all" ? (
        <p className="text-xs text-muted-foreground">
          Earlier aggregate opens are grouped at their last recorded open time. New opens have
          individual timestamps.
        </p>
      ) : null}

      {/* Mobile stacked activity list */}
      <div className="divide-y overflow-hidden rounded-xl border bg-card md:hidden">
        {filteredEntries.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">{emptyMessage}</p>
        ) : (
          filteredEntries.map((entry) => (
            <div key={`${entry.userId}:${entry.reportId}`} className="flex items-start gap-3 p-3.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{entry.reportName}</p>
                <p className="mt-0.5 truncate text-xs text-foreground/80">{entry.userName}</p>
                <p className="truncate text-[11px] text-muted-foreground">{entry.userEmail}</p>
                <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
                  {new Date(entry.lastViewedAt).toLocaleString()}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-lg font-semibold leading-none tabular-nums text-foreground">
                  {entry.viewCount}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {entry.viewCount === 1 ? "open" : "opens"}
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-lg border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Report</TableHead>
              <TableHead className="text-right">Opens</TableHead>
              <TableHead>Last opened</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredEntries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              filteredEntries.map((entry) => (
                <TableRow key={`${entry.userId}:${entry.reportId}`}>
                  <TableCell>
                    <div className="font-medium">{entry.userName}</div>
                    <div className="text-xs text-muted-foreground">{entry.userEmail}</div>
                  </TableCell>
                  <TableCell className="font-medium">{entry.reportName}</TableCell>
                  <TableCell className="text-right tabular-nums">{entry.viewCount}</TableCell>
                  <TableCell className="tabular-nums">
                    {new Date(entry.lastViewedAt).toLocaleString()}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
