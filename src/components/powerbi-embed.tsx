import { Link } from "@tanstack/react-router";
import { PlugZap, RefreshCw, TriangleAlert } from "lucide-react";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import type {
  IReportEmbedConfiguration,
  Page,
  Report as PowerBiReport,
  service as PowerBiServiceNS,
} from "powerbi-client";

import { usePortal } from "@/components/portal-provider";
import { ReportCanvasSkeleton } from "@/components/report-skeleton";
import { Button } from "@/components/ui/button";

export interface PowerBiPageState {
  names: string[];
  activeIndex: number;
}

export type PowerBiDisplayMode = "fitToPage" | "fitToWidth" | "actualSize";

export interface PowerBiEmbedHandle {
  refresh: () => Promise<void>;
  goToPage: (direction: -1 | 1) => Promise<boolean>;
  setPageByIndex: (index: number) => Promise<void>;
  toggleFiltersPane: () => Promise<boolean>;
  resetFilters: () => Promise<void>;
  print: () => Promise<void>;
  setDisplayMode: (mode: PowerBiDisplayMode) => Promise<void>;
}

interface PowerBiEmbedProps {
  reportId: string;
  title: string;
  isAdmin: boolean;
  onPagesChange?: (state: PowerBiPageState) => void;
  onReadyChange?: (ready: boolean) => void;
}

const TOKEN_REFRESH_LEAD_MS = 2 * 60 * 1000;
const MIN_REFRESH_DELAY_MS = 30_000;

/**
 * Mounts an authenticated "app owns data" Power BI report inside this container using the
 * official `powerbi-client` SDK and a short-lived embed token issued by the server.
 */
export const PowerBiEmbed = forwardRef<PowerBiEmbedHandle, PowerBiEmbedProps>(function PowerBiEmbed(
  { reportId, title, isAdmin, onPagesChange, onReadyChange },
  ref,
) {
  const { getPowerBiEmbedConfig } = usePortal();
  const containerRef = useRef<HTMLDivElement>(null);
  const serviceRef = useRef<PowerBiServiceNS.Service | null>(null);
  const reportInstanceRef = useRef<PowerBiReport | null>(null);
  const pagesRef = useRef<Page[]>([]);
  const activeIndexRef = useRef(0);
  const filtersVisibleRef = useRef(false);
  const pbiModelsRef = useRef<typeof import("powerbi-client").models | null>(null);
  const refreshTimerRef = useRef<number | null>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "unconfigured" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [attempt, setAttempt] = useState(0);

  const clearRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, []);

  const syncPages = useCallback(
    async (instance: PowerBiReport) => {
      try {
        const allPages = await instance.getPages();
        const visiblePages = allPages.filter((page) => page.visibility === 0);
        const list = visiblePages.length > 0 ? visiblePages : allPages;
        pagesRef.current = list;
        const activeIdx = Math.max(
          0,
          list.findIndex((page) => page.isActive),
        );
        activeIndexRef.current = activeIdx;
        onPagesChange?.({
          names: list.map((page) => page.displayName || page.name),
          activeIndex: activeIdx,
        });
      } catch {
        pagesRef.current = [];
        activeIndexRef.current = 0;
        onPagesChange?.({ names: [], activeIndex: 0 });
      }
    },
    [onPagesChange],
  );

  useImperativeHandle(
    ref,
    () => ({
      async refresh() {
        const instance = reportInstanceRef.current;
        if (!instance) {
          setAttempt((k) => k + 1);
          return;
        }
        try {
          await instance.refresh();
        } catch {
          setAttempt((k) => k + 1);
        }
      },
      async goToPage(direction: -1 | 1) {
        const instance = reportInstanceRef.current;
        const pages = pagesRef.current;
        if (!instance || pages.length <= 1) return false;
        const nextIdx = activeIndexRef.current + direction;
        const target = pages[nextIdx];
        if (!target) return false;
        try {
          await instance.setPage(target.name);
          activeIndexRef.current = nextIdx;
          onPagesChange?.({
            names: pages.map((page) => page.displayName || page.name),
            activeIndex: nextIdx,
          });
          return true;
        } catch {
          // Ignore transient page switch errors from the iframe.
          return false;
        }
      },
      async setPageByIndex(index: number) {
        const instance = reportInstanceRef.current;
        const pages = pagesRef.current;
        const target = pages[index];
        if (!instance || !target || index === activeIndexRef.current) return;
        try {
          await instance.setPage(target.name);
          activeIndexRef.current = index;
          onPagesChange?.({
            names: pages.map((page) => page.displayName || page.name),
            activeIndex: index,
          });
        } catch {
          // Ignore transient page switch errors from the iframe.
        }
      },
      async toggleFiltersPane() {
        const instance = reportInstanceRef.current;
        if (!instance) return filtersVisibleRef.current;
        const next = !filtersVisibleRef.current;
        try {
          await instance.updateSettings({
            panes: {
              filters: { visible: next, expanded: next },
            },
          });
          filtersVisibleRef.current = next;
        } catch {
          // Ignore transient settings errors from the iframe.
        }
        return filtersVisibleRef.current;
      },
      async resetFilters() {
        const instance = reportInstanceRef.current;
        if (!instance) return;
        await instance.resetPersistentFilters();
      },
      async print() {
        const instance = reportInstanceRef.current;
        if (!instance) return;
        await instance.print();
      },
      async setDisplayMode(mode: PowerBiDisplayMode) {
        const instance = reportInstanceRef.current;
        const models = pbiModelsRef.current;
        if (!instance || !models) return;
        const displayOption =
          mode === "fitToWidth"
            ? models.DisplayOption.FitToWidth
            : mode === "actualSize"
              ? models.DisplayOption.ActualSize
              : models.DisplayOption.FitToPage;
        await instance.updateSettings({
          layoutType: models.LayoutType.Custom,
          customLayout: { displayOption },
        });
      },
    }),
    [onPagesChange],
  );

  useEffect(() => {
    let cancelled = false;
    filtersVisibleRef.current = false;
    onReadyChange?.(false);
    onPagesChange?.({ names: [], activeIndex: 0 });
    setStatus("loading");
    setErrorMessage("");
    clearRefreshTimer();

    const scheduleTokenRefresh = (instance: PowerBiReport, expirationIso: string) => {
      clearRefreshTimer();
      const expiresAtMs = Date.parse(expirationIso);
      if (!Number.isFinite(expiresAtMs)) return;
      const delayMs = Math.max(
        MIN_REFRESH_DELAY_MS,
        expiresAtMs - Date.now() - TOKEN_REFRESH_LEAD_MS,
      );
      refreshTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        void getPowerBiEmbedConfig(reportId).then((res) => {
          if (cancelled) return;
          if (!res.ok) {
            setStatus("error");
            setErrorMessage(res.error);
            onReadyChange?.(false);
            return;
          }
          void instance
            .setAccessToken(res.data.embedToken)
            .then(() => {
              if (!cancelled) {
                scheduleTokenRefresh(instance, res.data.expiration);
              }
            })
            .catch(() => {
              if (!cancelled) {
                setStatus("error");
                setErrorMessage("Your Power BI embed session expired. Refresh to continue.");
                onReadyChange?.(false);
              }
            });
        });
      }, delayMs);
    };

    const container = containerRef.current;

    const mountReport = async () => {
      if (!container) return;

      const tokenResult = await getPowerBiEmbedConfig(reportId);
      if (cancelled) return;

      if (!tokenResult.ok) {
        if (tokenResult.code === "POWERBI_NOT_CONFIGURED") {
          setStatus("unconfigured");
          setErrorMessage(tokenResult.error);
        } else {
          setStatus("error");
          setErrorMessage(tokenResult.error);
        }
        return;
      }

      try {
        const pbi = await import("powerbi-client");
        pbiModelsRef.current = pbi.models;
        if (cancelled || !containerRef.current) return;

        if (!serviceRef.current) {
          serviceRef.current = new pbi.service.Service(
            pbi.factories.hpmFactory,
            pbi.factories.wpmpFactory,
            pbi.factories.routerFactory,
          );
        }

        const powerbiService = serviceRef.current;
        powerbiService.reset(container);

        const embedConfig: IReportEmbedConfiguration = {
          type: "report",
          id: tokenResult.data.powerBiReportId,
          embedUrl: tokenResult.data.embedUrl,
          accessToken: tokenResult.data.embedToken,
          tokenType: pbi.models.TokenType.Embed,
          permissions: pbi.models.Permissions.Read,
          viewMode: pbi.models.ViewMode.View,
          settings: {
            panes: {
              filters: { visible: false, expanded: false },
              pageNavigation: { visible: true },
            },
            background: pbi.models.BackgroundType.Transparent,
          },
        };

        const report = powerbiService.embed(container, embedConfig) as PowerBiReport;
        reportInstanceRef.current = report;

        report.off("loaded");
        report.on("loaded", () => {
          if (cancelled) return;
          setStatus("ready");
          onReadyChange?.(true);
          void syncPages(report);
        });

        report.off("pageChanged");
        report.on("pageChanged", () => {
          if (cancelled) return;
          void syncPages(report);
        });

        report.off("error");
        report.on("error", (event) => {
          if (cancelled) return;
          const detail = event?.detail as { message?: string } | undefined;
          const msg =
            typeof detail?.message === "string" && detail.message.trim()
              ? detail.message
              : "Power BI encountered an error while displaying this report.";
          setErrorMessage(msg);
          setStatus("error");
          onReadyChange?.(false);
        });

        scheduleTokenRefresh(report, tokenResult.data.expiration);
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(
          err instanceof Error ? err.message : "Could not initialize the Power BI report viewer.",
        );
      }
    };

    void mountReport();

    return () => {
      cancelled = true;
      clearRefreshTimer();
      reportInstanceRef.current = null;
      pagesRef.current = [];
      activeIndexRef.current = 0;
      if (serviceRef.current && container) {
        try {
          serviceRef.current.reset(container);
        } catch {
          // Container may already be detached.
        }
      }
    };
  }, [
    attempt,
    clearRefreshTimer,
    getPowerBiEmbedConfig,
    onPagesChange,
    onReadyChange,
    reportId,
    syncPages,
  ]);

  return (
    <div className="relative min-h-0 w-full flex-1 overflow-hidden">
      <div
        ref={containerRef}
        aria-label={title}
        data-testid="powerbi-sdk-container"
        className="absolute inset-0 h-full w-full"
      />
      {status === "loading" ? (
        <div className="absolute inset-0 bg-background">
          <ReportCanvasSkeleton label="Connecting to Power BI…" />
        </div>
      ) : null}
      {status === "unconfigured" ? (
        <div className="absolute inset-0 flex items-center justify-center bg-background p-6">
          <div className="max-w-lg text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <PlugZap className="size-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-foreground">
              Power BI server credentials required
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {errorMessage} Add your Microsoft Entra service principal settings on the server to
              issue secure embed tokens for “{title}”.
            </p>
            {isAdmin ? (
              <div className="mt-5 rounded-md border bg-muted/30 p-3 text-left text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Required server environment variables</p>
                <ul className="mt-2 space-y-1 font-mono text-[11px] text-foreground/90">
                  <li>POWERBI_TENANT_ID</li>
                  <li>POWERBI_CLIENT_ID</li>
                  <li>POWERBI_CLIENT_SECRET</li>
                </ul>
                <Button asChild variant="link" className="mt-2 h-auto p-0 text-xs">
                  <Link to="/admin">Manage reports in Administration</Link>
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      {status === "error" ? (
        <div className="absolute inset-0 flex items-center justify-center bg-background p-6">
          <div className="max-w-md text-center" role="alert">
            <TriangleAlert className="mx-auto size-8 text-destructive" />
            <p className="mt-3 text-sm font-medium text-foreground">
              The Power BI report could not be loaded
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{errorMessage}</p>
            <Button size="sm" className="mt-4" onClick={() => setAttempt((k) => k + 1)}>
              <RefreshCw className="size-4" />
              Try again
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
});
