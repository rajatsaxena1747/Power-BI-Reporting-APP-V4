import { createFileRoute, Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize2,
  Minimize2,
  Network,
  PlugZap,
  RefreshCw,
  Star,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { usePortal } from "@/components/portal-provider";
import { PublicEmbed } from "@/components/public-embed";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { pageHead } from "@/lib/head";
import type { Report } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/reports/$reportId")({
  head: () => pageHead("Report", "View an embedded Power BI report."),
  component: ReportViewer,
});

function ReportViewer() {
  const { reportId } = Route.useParams();
  const p = usePortal();
  const { markViewed, recordReportView, verifyReportAccess } = p;
  const localReport = p.accessibleReports.find((r) => r.id === reportId);
  const frameRef = useRef<HTMLDivElement>(null);
  const viewEventRef = useRef<{ reportId: string; viewId: string } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [viewLogError, setViewLogError] = useState<string | null>(null);
  const [serverState, setServerState] = useState<{
    checkedId: string;
    authorized: boolean;
    report?: Report;
  }>({ checkedId: "", authorized: false });

  useEffect(() => {
    let active = true;
    setServerState({ checkedId: "", authorized: false });
    void verifyReportAccess(reportId)
      .then((res) => {
        if (!active) return;
        setServerState({
          checkedId: reportId,
          authorized: res.authorized,
          ...(res.report ? { report: res.report } : {}),
        });
      })
      .catch(() => {
        if (!active) return;
        setServerState({ checkedId: reportId, authorized: false });
      });
    return () => {
      active = false;
    };
  }, [reportId, verifyReportAccess]);

  const verifying = serverState.checkedId !== reportId;
  const report =
    !verifying && serverState.authorized ? (serverState.report ?? localReport) : undefined;
  const available = Boolean(report);

  useEffect(() => {
    if (!available) return;
    markViewed(reportId);
    setViewLogError(null);

    let event = viewEventRef.current;
    if (!event || event.reportId !== reportId) {
      event = { reportId, viewId: crypto.randomUUID() };
      viewEventRef.current = event;
    }

    let active = true;
    void recordReportView(reportId, event.viewId)
      .then(() => {
        if (active) setViewLogError(null);
      })
      .catch((error: unknown) => {
        if (active) {
          setViewLogError(
            error instanceof Error ? error.message : "The report view could not be recorded.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [available, reportId, markViewed, recordReportView]);

  const reportName = report?.name;
  useEffect(() => {
    if (reportName) document.title = `${reportName} · Enterprise Reporting Portal`;
  }, [reportName]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frameRef.current?.requestFullscreen();
  };

  if (verifying) {
    return (
      <div
        className="mx-auto mt-16 flex max-w-md items-center justify-center gap-2 text-sm text-muted-foreground"
        role="status"
      >
        <Loader2 className="size-5 animate-spin text-primary" />
        Verifying report access…
      </div>
    );
  }

  if (!report) {
    return (
      <div className="mx-auto mt-16 max-w-md text-center" role="alert">
        <TriangleAlert className="mx-auto size-10 text-destructive" />
        <h1 className="mt-4 text-xl font-semibold text-foreground">Report not available</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This report does not exist, has been deactivated, or your role does not have access to it.
        </p>
        <Button asChild className="mt-6">
          <Link to="/reports">
            <ArrowLeft className="size-4" />
            Back to reports
          </Link>
        </Button>
      </div>
    );
  }

  const favourite = p.favouriteIds.includes(report.id);
  const configured = Boolean(report.workspaceId && report.powerBiReportId);
  const related = p.accessibleReports.filter(
    (r) => r.categoryId === report.categoryId && r.companyId === report.companyId,
  );

  return (
    <div className="flex h-full flex-col">
      {viewLogError ? (
        <Alert variant="destructive" className="mb-4">
          <AlertTitle>Report activity was not recorded</AlertTitle>
          <AlertDescription>{viewLogError}</AlertDescription>
        </Alert>
      ) : null}
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/">Home</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/reports">All Reports</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/reports" search={{ category: report.categoryId }}>
                {p.categoryName(report.categoryId)}
              </Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{report.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/reports">
              <ArrowLeft className="size-4" />
              Back to reports
            </Link>
          </Button>
          <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
            {report.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            aria-pressed={favourite}
            aria-label={favourite ? "Remove from favourites" : "Add to favourites"}
            onClick={() => p.toggleFavourite(report.id)}
          >
            <Star className={cn("size-4", favourite && "fill-primary text-primary")} />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                Switch report
                <ChevronDown className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel>{p.categoryName(report.categoryId)}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {related.map((r) => (
                <DropdownMenuItem key={r.id} asChild disabled={r.id === report.id}>
                  <Link to="/reports/$reportId" params={{ reportId: r.id }}>
                    <span className="truncate">{r.name}</span>
                    {r.id === report.id ? (
                      <span className="ml-auto text-xs text-muted-foreground">Open now</span>
                    ) : null}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="flex items-center rounded-md border">
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled
              aria-label="Previous report page"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="px-2 text-xs text-muted-foreground">Pages</span>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled
              aria-label="Next report page"
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={!report.publicEmbedUrl}
            onClick={() => setReloadKey((k) => k + 1)}
          >
            <RefreshCw className="size-4" />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={toggleFullscreen}>
            {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            {fullscreen ? "Exit full screen" : "Full screen"}
          </Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        <Badge variant="secondary" className="font-normal">
          {p.categoryName(report.categoryId)}
        </Badge>
        <span className="inline-flex items-center gap-1.5">
          <Building2 className="size-3.5" />
          {p.companyName(report.companyId)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Network className="size-3.5" />
          {report.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") ||
            "No business unit"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="size-3.5" />
          Added {format(parseISO(report.addedAt), "d MMM yyyy")}
        </span>
        {report.description ? <span className="basis-full">{report.description}</span> : null}
      </div>

      {/* Phase 4: the Power BI JavaScript SDK mounts the real report into this container. */}
      <div
        ref={frameRef}
        data-testid="report-embed"
        className={cn(
          "mt-4 flex h-[calc(100dvh-17rem)] min-h-[520px] rounded-lg border bg-muted/40",
          report.publicEmbedUrl
            ? "overflow-hidden bg-background"
            : "items-center justify-center p-6",
        )}
      >
        {report.publicEmbedUrl ? (
          <PublicEmbed
            key={`${report.id}-${reloadKey}`}
            title={report.name}
            url={report.publicEmbedUrl}
            onRetry={() => setReloadKey((k) => k + 1)}
          />
        ) : (
          <div className="max-w-lg text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <PlugZap className="size-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-foreground">
              Power BI report not connected yet
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Your existing “{report.name}” report will open here, with its own visuals, slicers,
              filters, bookmarks and drill-through, once Microsoft sign-in and Power BI embedding
              are connected. Page navigation and refresh become active at that point.
            </p>
            {p.isAdmin ? (
              <div className="mt-5 rounded-md border bg-background p-3 text-left text-sm">
                <p className="font-medium text-foreground">Report configuration</p>
                <p className="mt-1 text-muted-foreground">
                  {configured
                    ? "Workspace ID and Report ID are set for this report."
                    : "Workspace ID and Report ID have not been set for this report."}
                </p>
                <Button asChild variant="link" className="mt-1 h-auto p-0">
                  <Link to="/admin">Manage in Administration</Link>
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
