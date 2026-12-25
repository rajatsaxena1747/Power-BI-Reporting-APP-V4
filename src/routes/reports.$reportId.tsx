import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Link2,
  Maximize2,
  Minimize2,
  MoreVertical,
  Network,
  PlugZap,
  Printer,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Star,
  TriangleAlert,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { usePortal } from "@/components/portal-provider";
import {
  PowerBiEmbed,
  type PowerBiDisplayMode,
  type PowerBiEmbedHandle,
  type PowerBiPageState,
} from "@/components/powerbi-embed";
import { PublicEmbed } from "@/components/public-embed";
import { ReportCanvasSkeleton } from "@/components/report-skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { categoryTone } from "@/lib/category-icons";
import { formatDisplayDate } from "@/lib/format-date";
import { pageHead } from "@/lib/head";
import type { Report } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

const viewerSearchSchema = z.object({
  page: z.string().optional(),
});

export const Route = createFileRoute("/reports/$reportId")({
  validateSearch: viewerSearchSchema,
  head: () => pageHead("Report", "View an embedded Power BI report."),
  component: ReportViewer,
});

function ReportViewer() {
  const { reportId } = Route.useParams();
  const { page: urlPage } = Route.useSearch();
  const navigate = Route.useNavigate();
  const p = usePortal();
  const { markViewed, recordReportView, verifyReportAccess, toggleFavourite } = p;
  const localReport = p.accessibleReports.find((r) => r.id === reportId);
  const frameRef = useRef<HTMLDivElement>(null);
  const pbiRef = useRef<PowerBiEmbedHandle>(null);
  const viewEventRef = useRef<{ reportId: string; viewId: string } | null>(null);
  const initialPageAppliedRef = useRef<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [pbiReady, setPbiReady] = useState(false);
  const [pbiPages, setPbiPages] = useState<PowerBiPageState>({ names: [], activeIndex: 0 });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [displayMode, setDisplayMode] = useState<PowerBiDisplayMode>("fitToPage");
  const [copiedLink, setCopiedLink] = useState(false);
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

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frameRef.current?.requestFullscreen();
  }, []);

  useEffect(() => {
    setFiltersOpen(false);
    setDisplayMode("fitToPage");
    initialPageAppliedRef.current = null;
  }, [reportId]);

  useEffect(() => {
    if (!pbiReady || pbiPages.names.length === 0) return;

    // Restore page from ?page= URL param once per report load.
    if (initialPageAppliedRef.current !== reportId) {
      initialPageAppliedRef.current = reportId;
      if (urlPage) {
        const targetIndex = pbiPages.names.findIndex(
          (name) => name.toLowerCase() === urlPage.trim().toLowerCase(),
        );
        const numericIndex = /^\d+$/.test(urlPage.trim()) ? Number(urlPage.trim()) - 1 : -1;
        const resolved =
          targetIndex >= 0
            ? targetIndex
            : numericIndex >= 0 && numericIndex < pbiPages.names.length
              ? numericIndex
              : -1;
        if (resolved >= 0 && resolved !== pbiPages.activeIndex) {
          void pbiRef.current?.setPageByIndex(resolved);
          return;
        }
      }
    }

    const activeName = pbiPages.names[pbiPages.activeIndex];
    if (activeName && activeName !== urlPage) {
      void navigate({
        to: ".",
        replace: true,
        search: { page: activeName },
      });
    }
  }, [pbiReady, pbiPages, reportId, urlPage, navigate]);

  useEffect(() => {
    if (!available) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === "f") {
        e.preventDefault();
        toggleFullscreen();
      } else if (key === "s") {
        e.preventDefault();
        toggleFavourite(reportId);
      } else if (key === "[" && pbiReady && pbiPages.activeIndex > 0) {
        e.preventDefault();
        void pbiRef.current?.goToPage(-1);
      } else if (key === "]" && pbiReady && pbiPages.activeIndex < pbiPages.names.length - 1) {
        e.preventDefault();
        void pbiRef.current?.goToPage(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [available, pbiReady, pbiPages, reportId, toggleFullscreen, toggleFavourite]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      toast.success("Report link copied");
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Could not copy link to clipboard.");
    }
  };

  const handleToggleFilters = async () => {
    const next = await pbiRef.current?.toggleFiltersPane();
    if (typeof next === "boolean") setFiltersOpen(next);
  };

  const handleDisplayMode = async (mode: PowerBiDisplayMode) => {
    setDisplayMode(mode);
    try {
      await pbiRef.current?.setDisplayMode(mode);
    } catch {
      toast.error("Could not update report layout mode.");
    }
  };

  const handleResetFilters = async () => {
    try {
      await pbiRef.current?.resetFilters();
      toast.success("Filters reset to default");
    } catch {
      toast.error("Could not reset report filters.");
    }
  };

  const handlePrint = async () => {
    try {
      await pbiRef.current?.print();
    } catch {
      toast.error("Could not open print preview for this report.");
    }
  };

  if (verifying) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2 pb-2">
          <div className="h-8 w-20 animate-pulse rounded-md bg-muted" />
          <div className="h-5 w-48 animate-pulse rounded-md bg-muted" />
        </div>
        <div className="flex min-h-[460px] flex-1 overflow-hidden rounded-xl border bg-background sm:rounded-lg md:min-h-[600px]">
          <ReportCanvasSkeleton label="Verifying report access…" />
        </div>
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
  const hasPublicUrl = Boolean(report.publicEmbedUrl);
  const hasEmbed = configured || hasPublicUrl;
  const canPrevPage = configured && pbiReady && pbiPages.activeIndex > 0;
  const canNextPage = configured && pbiReady && pbiPages.activeIndex < pbiPages.names.length - 1;
  const pageLabel =
    configured && pbiPages.names.length > 0
      ? `${pbiPages.activeIndex + 1} / ${pbiPages.names.length}`
      : "Pages";
  const related = p.accessibleReports.filter(
    (r) => r.categoryId === report.categoryId && r.companyId === report.companyId,
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {viewLogError ? (
        <Alert variant="destructive" className="mb-3">
          <AlertTitle>Report activity was not recorded</AlertTitle>
          <AlertDescription>{viewLogError}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-1.5 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 shrink-0 px-2.5 md:h-8 md:px-2.5"
          >
            <Link to="/reports" aria-label="Back to reports">
              <ArrowLeft className="size-4" />
              <span className="hidden lg:inline">Reports</span>
            </Link>
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold leading-tight tracking-tight text-foreground sm:text-lg">
              {report.name}
            </h1>
            <div className="mt-0.5 hidden min-w-0 items-center gap-x-2.5 text-[11px] leading-tight text-muted-foreground sm:flex">
              <Link
                to="/reports"
                search={{ category: report.categoryId }}
                className={cn(
                  "shrink-0 font-medium hover:underline",
                  categoryTone(report.categoryId).text,
                )}
              >
                {p.categoryName(report.categoryId)}
              </Link>
              <span className="inline-flex shrink-0 items-center gap-1">
                <Building2 className="size-3" />
                {p.companyName(report.companyId)}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1">
                <Network className="size-3" />
                {report.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") ||
                  "No business unit"}
              </span>
              <span className="hidden shrink-0 items-center gap-1 tabular-nums xl:inline-flex">
                <CalendarDays className="size-3" />
                Added {formatDisplayDate(report.addedAt)}
              </span>
              {report.description ? (
                <span className="hidden min-w-0 truncate lg:inline" title={report.description}>
                  · {report.description}
                </span>
              ) : null}
            </div>
          </div>
          <Button
            variant="outline"
            size="icon"
            className="size-9 shrink-0 md:hidden"
            aria-pressed={favourite}
            aria-label={favourite ? "Remove from favourites" : "Add to favourites"}
            onClick={() => p.toggleFavourite(report.id)}
          >
            <Star className={cn("size-4", favourite && "fill-primary text-primary")} />
          </Button>
        </div>
        <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto pb-0.5 md:overflow-visible md:pb-0">
          <Button
            variant="outline"
            size="icon"
            className="hidden size-8 md:inline-flex"
            aria-pressed={favourite}
            aria-label={favourite ? "Remove from favourites" : "Add to favourites"}
            onClick={() => p.toggleFavourite(report.id)}
          >
            <Star className={cn("size-4", favourite && "fill-primary text-primary")} />
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="size-9 shrink-0 md:size-8"
                aria-label="Report details"
                title="Report details"
              >
                <Info className="size-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 space-y-3">
              <div>
                <p className="text-sm font-semibold text-foreground">{report.name}</p>
                {report.description ? (
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {report.description}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">No description provided.</p>
                )}
              </div>
              <dl className="space-y-1.5 border-t pt-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Category</dt>
                  <dd className={cn("font-medium", categoryTone(report.categoryId).text)}>
                    {p.categoryName(report.categoryId)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Company</dt>
                  <dd className="truncate font-medium text-foreground">
                    {p.companyName(report.companyId)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Business unit</dt>
                  <dd className="truncate text-right font-medium text-foreground">
                    {report.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") || "—"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Added</dt>
                  <dd className="tabular-nums text-foreground">
                    {formatDisplayDate(report.addedAt)}
                  </dd>
                </div>
              </dl>
              <p className="border-t pt-2.5 text-[11px] text-muted-foreground">
                Shortcuts: <kbd className="rounded border px-1 font-mono">F</kbd> fullscreen ·{" "}
                <kbd className="rounded border px-1 font-mono">S</kbd> star ·{" "}
                <kbd className="rounded border px-1 font-mono">[</kbd>{" "}
                <kbd className="rounded border px-1 font-mono">]</kbd> pages
              </p>
            </PopoverContent>
          </Popover>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 shrink-0 whitespace-nowrap md:h-8">
                Switch report
                {related.length > 1 ? (
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
                    {related.length}
                  </span>
                ) : null}
                <ChevronDown className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel>{p.categoryName(report.categoryId)}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {related.map((r) => (
                <DropdownMenuItem
                  key={r.id}
                  asChild
                  disabled={r.id === report.id}
                  className="min-h-[40px] md:min-h-[32px]"
                >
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
          <Button
            variant="outline"
            size="icon"
            className="size-9 shrink-0 md:size-8"
            aria-label="Copy report link"
            title="Copy report link"
            onClick={() => void handleCopyLink()}
          >
            {copiedLink ? (
              <Check className="size-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Link2 className="size-4" />
            )}
          </Button>
          {configured ? (
            <Button
              variant={filtersOpen ? "secondary" : "outline"}
              size="sm"
              className="h-9 shrink-0 whitespace-nowrap md:h-8"
              disabled={!pbiReady}
              aria-pressed={filtersOpen}
              onClick={() => void handleToggleFilters()}
            >
              <SlidersHorizontal className="size-4" />
              <span className="hidden sm:inline">Filters</span>
            </Button>
          ) : null}
          <div className="flex shrink-0 items-center rounded-md border">
            <Button
              variant="ghost"
              size="icon"
              className="size-9 md:size-8"
              disabled={!canPrevPage}
              aria-label="Previous report page"
              onClick={() => void pbiRef.current?.goToPage(-1)}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 gap-1 rounded-none border-x px-2 text-xs tabular-nums text-muted-foreground hover:text-foreground md:h-8"
                  disabled={!configured || !pbiReady || pbiPages.names.length === 0}
                  aria-label="Choose report page"
                >
                  <span className="max-w-[96px] truncate sm:max-w-[120px]">
                    {configured && pbiPages.names[pbiPages.activeIndex] ? pageLabel : "Pages"}
                  </span>
                  <ChevronDown className="size-3.5 shrink-0 opacity-70" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" className="max-h-72 w-56 overflow-y-auto">
                <DropdownMenuLabel>Report pages</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {pbiPages.names.map((name, idx) => {
                  const active = idx === pbiPages.activeIndex;
                  return (
                    <DropdownMenuItem
                      key={`${idx}-${name}`}
                      className="min-h-[38px] md:min-h-[32px]"
                      onSelect={() => void pbiRef.current?.setPageByIndex(idx)}
                    >
                      <span className="truncate">{name}</span>
                      {active ? <Check className="ml-auto size-4 text-primary" /> : null}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="ghost"
              size="icon"
              className="size-9 md:size-8"
              disabled={!canNextPage}
              aria-label="Next report page"
              onClick={() => void pbiRef.current?.goToPage(1)}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-9 shrink-0 whitespace-nowrap md:h-8"
            disabled={!hasEmbed}
            onClick={() => {
              if (configured) {
                void pbiRef.current?.refresh();
              } else {
                setReloadKey((k) => k + 1);
              }
            }}
          >
            <RefreshCw className="size-4" />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 shrink-0 whitespace-nowrap md:h-8"
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            {fullscreen ? "Exit" : "Full screen"}
          </Button>
          {configured ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-9 shrink-0 md:size-8"
                  aria-label="More report actions"
                  title="More report actions"
                  disabled={!pbiReady}
                >
                  <MoreVertical className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>Display mode</DropdownMenuLabel>
                {(
                  [
                    { id: "fitToPage", label: "Fit to page" },
                    { id: "fitToWidth", label: "Fit to width" },
                    { id: "actualSize", label: "Actual size" },
                  ] as const
                ).map((item) => (
                  <DropdownMenuItem
                    key={item.id}
                    className="min-h-[38px] md:min-h-[32px]"
                    onSelect={() => void handleDisplayMode(item.id)}
                  >
                    <span>{item.label}</span>
                    {displayMode === item.id ? (
                      <Check className="ml-auto size-4 text-primary" />
                    ) : null}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="min-h-[38px] md:min-h-[32px]"
                  onSelect={() => void handleResetFilters()}
                >
                  <RotateCcw className="size-4" />
                  Reset filters
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="min-h-[38px] md:min-h-[32px]"
                  onSelect={() => void handlePrint()}
                >
                  <Printer className="size-4" />
                  Print report
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>

      <div className="mt-1.5 flex items-center gap-x-2.5 overflow-x-auto text-[11px] text-muted-foreground no-scrollbar sm:hidden">
        <Link
          to="/reports"
          search={{ category: report.categoryId }}
          className={cn("shrink-0 font-medium", categoryTone(report.categoryId).text)}
        >
          {p.categoryName(report.categoryId)}
        </Link>
        <span className="inline-flex shrink-0 items-center gap-1">
          <Building2 className="size-3" />
          {p.companyName(report.companyId)}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <Network className="size-3" />
          {report.businessUnitIds.map((id) => p.businessUnitName(id)).join(", ") ||
            "No business unit"}
        </span>
      </div>

      {/* The official Power BI JavaScript SDK mounts private reports into this container. */}
      <div
        ref={frameRef}
        data-testid="report-embed"
        className={cn(
          "mt-2 flex min-h-[460px] flex-1 rounded-xl border bg-muted/40 sm:mt-2.5 sm:rounded-lg md:min-h-[600px]",
          fullscreen && "mt-0 h-screen w-screen rounded-none border-0 sm:mt-0 sm:rounded-none",
          hasEmbed
            ? "flex-col overflow-hidden bg-background"
            : "items-center justify-center p-5 sm:p-6",
        )}
      >
        {configured ? (
          <PowerBiEmbed
            key={report.id}
            ref={pbiRef}
            reportId={report.id}
            title={report.name}
            isAdmin={p.isAdmin}
            onPagesChange={setPbiPages}
            onReadyChange={setPbiReady}
          />
        ) : report.publicEmbedUrl ? (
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
