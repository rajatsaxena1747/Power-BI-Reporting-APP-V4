import { Loader2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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

  const currentEntries = loadedRange === range ? entries : [];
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

  const totalViews = currentEntries.reduce((sum, entry) => sum + entry.viewCount, 0);
  const rangeLabel = {
    week: "the last 7 days",
    month: "the last 30 days",
    quarter: "the last 90 days",
    all: "all time",
  }[range];

  const emptyMessage =
    loading && currentEntries.length === 0
      ? "Loading report activity…"
      : error && currentEntries.length === 0
        ? "Report activity is unavailable."
        : currentEntries.length
          ? "No activity matches your search."
          : "No report views recorded yet.";

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <p className="text-sm tabular-nums text-muted-foreground">
          {loadedRange !== range
            ? "Loading report activity…"
            : `${totalViews} authorized report opens in ${rangeLabel} across ${currentEntries.length} user/report pairs.`}
        </p>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
          <div className="flex gap-2">
            <Select
              value={range}
              onValueChange={(value) => {
                const nextRange = REPORT_ACTIVITY_RANGES.find((candidate) => candidate === value);
                if (nextRange) setRange(nextRange);
              }}
            >
              <SelectTrigger
                aria-label="Filter report activity by time"
                className="h-10 min-w-0 flex-1 sm:h-9 sm:w-44 sm:flex-none"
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
          </div>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search users or reports"
            aria-label="Search report activity"
            className="h-10 text-base sm:h-9 sm:w-64 sm:text-sm"
          />
        </div>
      </div>

      {error ? (
        <Alert variant="destructive" className="mb-4">
          <AlertTitle>Could not load report activity</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {range !== "all" ? (
        <p className="mb-3 text-xs text-muted-foreground">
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
