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

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {loadedRange !== range
            ? "Loading report activity…"
            : `${totalViews} authorized report opens in ${rangeLabel} across ${currentEntries.length} user/report pairs.`}
        </p>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <Select
            value={range}
            onValueChange={(value) => {
              const nextRange = REPORT_ACTIVITY_RANGES.find((candidate) => candidate === value);
              if (nextRange) setRange(nextRange);
            }}
          >
            <SelectTrigger aria-label="Filter report activity by time" className="sm:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="week">Last week</SelectItem>
              <SelectItem value="month">Last month</SelectItem>
              <SelectItem value="quarter">Last quarter</SelectItem>
              <SelectItem value="all">All time</SelectItem>
            </SelectContent>
          </Select>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search users or reports"
            aria-label="Search report activity"
            className="sm:w-64"
          />
          <Button
            type="button"
            variant="outline"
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

      <div className="overflow-x-auto rounded-lg border">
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
            {loading && currentEntries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                  Loading report activity…
                </TableCell>
              </TableRow>
            ) : error && currentEntries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                  Report activity is unavailable.
                </TableCell>
              </TableRow>
            ) : filteredEntries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                  {currentEntries.length
                    ? "No activity matches your search."
                    : "No report views recorded yet."}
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
                  <TableCell>{new Date(entry.lastViewedAt).toLocaleString()}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
