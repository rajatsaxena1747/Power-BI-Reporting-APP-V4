import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Link2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  PlugZap,
  RefreshCw,
  Search,
  Tv,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { EmptyState, PageHeader } from "@/components/page-header";
import { usePortal } from "@/components/portal-provider";
import {
  PowerBiEmbed,
  type PowerBiEmbedHandle,
  type PowerBiPageState,
} from "@/components/powerbi-embed";
import { PublicEmbed } from "@/components/public-embed";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { categoryTone, reportIcon } from "@/lib/category-icons";
import { pageHead } from "@/lib/head";
import { searchReports, type Report } from "@/lib/portal-data";
import { cn } from "@/lib/utils";

const INTERVAL_OPTIONS = [
  { value: 15, label: "15s" },
  { value: 30, label: "30s" },
  { value: 60, label: "1m" },
  { value: 120, label: "2m" },
  { value: 300, label: "5m" },
] as const;

type SlideSource = "favourites" | "all" | "category" | "custom";

const slideshowSearchSchema = z.object({
  source: z.enum(["favourites", "all", "category", "custom"]).optional(),
  category: z.string().optional(),
  ids: z.string().optional(),
  interval: z.string().optional(),
  cyclePages: z.enum(["0", "1"]).optional(),
  autostart: z.enum(["0", "1"]).optional(),
});

export const Route = createFileRoute("/slideshow")({
  validateSearch: slideshowSearchSchema,
  head: () =>
    pageHead(
      "TV Slideshow",
      "Auto-rotate Power BI reports in fullscreen for boardrooms and office screens.",
    ),
  component: SlideshowPage,
});

function parseIntervalSeconds(raw: string | undefined): number {
  const num = Number(raw);
  if (Number.isFinite(num) && INTERVAL_OPTIONS.some((o) => o.value === num)) {
    return num;
  }
  return 30;
}

function SlideshowPage() {
  const p = usePortal();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const favouriteReports = useMemo(
    () => p.favouriteIds.flatMap((id) => p.accessibleReports.find((r) => r.id === id) ?? []),
    [p.favouriteIds, p.accessibleReports],
  );

  const initialSource: SlideSource =
    search.source ?? (favouriteReports.length > 0 ? "favourites" : "all");
  const initialCustomIds = useMemo(
    () => (search.ids ? search.ids.split(",").filter(Boolean) : []),
    [search.ids],
  );

  const [source, setSource] = useState<SlideSource>(initialSource);
  const [categoryId, setCategoryId] = useState<string>(
    search.category ?? p.categories[0]?.id ?? "",
  );
  const [customIds, setCustomIds] = useState<string[]>(initialCustomIds);
  const [customQuery, setCustomQuery] = useState("");
  const [intervalSec, setIntervalSec] = useState<number>(() =>
    parseIntervalSeconds(search.interval),
  );
  const [cyclePages, setCyclePages] = useState<boolean>(search.cyclePages === "1");
  const [copiedLink, setCopiedLink] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(() => parseIntervalSeconds(search.interval));
  const [hudVisible, setHudVisible] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [pbiReady, setPbiReady] = useState(false);
  const [pbiPages, setPbiPages] = useState<PowerBiPageState>({ names: [], activeIndex: 0 });

  const stageRef = useRef<HTMLDivElement>(null);
  const pbiRef = useRef<PowerBiEmbedHandle>(null);
  const hudTimerRef = useRef<number | null>(null);
  const autoStartedRef = useRef(false);
  const advancingRef = useRef(false);
  const slideGenRef = useRef(0);

  // Sync setup state if route search params change while mounted.
  useEffect(() => {
    if (search.source) setSource(search.source);
    if (search.category) setCategoryId(search.category);
    if (search.ids) setCustomIds(search.ids.split(",").filter(Boolean));
    if (search.interval) {
      const next = parseIntervalSeconds(search.interval);
      setIntervalSec(next);
      setSecondsLeft(next);
    }
    if (search.cyclePages !== undefined) {
      setCyclePages(search.cyclePages === "1");
    }
  }, [search.source, search.category, search.ids, search.interval, search.cyclePages]);

  useEffect(() => {
    if (!categoryId && p.categories[0]) {
      setCategoryId(p.categories[0].id);
    }
  }, [categoryId, p.categories]);

  const deck: Report[] = useMemo(() => {
    if (source === "favourites") return favouriteReports;
    if (source === "category") {
      return p.scopedReports.filter((r) => r.categoryId === categoryId);
    }
    if (source === "custom") {
      const byId = new Map(p.accessibleReports.map((r) => [r.id, r]));
      return customIds.flatMap((id) => byId.get(id) ?? []);
    }
    return p.scopedReports;
  }, [source, favouriteReports, p.scopedReports, p.accessibleReports, categoryId, customIds]);

  const safeIndex = deck.length > 0 ? slideIndex % deck.length : 0;
  const currentReport = deck[safeIndex];
  const configured = Boolean(currentReport?.workspaceId && currentReport?.powerBiReportId);

  const filteredCustomCandidates = useMemo(
    () => searchReports(p.accessibleReports, customQuery.trim()),
    [p.accessibleReports, customQuery],
  );

  const buildShareUrl = useCallback(
    (autoStartFlag: boolean) => {
      const params = new URLSearchParams();
      params.set("source", source);
      if (source === "category" && categoryId) params.set("category", categoryId);
      if (source === "custom" && customIds.length > 0) params.set("ids", customIds.join(","));
      params.set("interval", String(intervalSec));
      params.set("cyclePages", cyclePages ? "1" : "0");
      if (autoStartFlag) params.set("autostart", "1");
      return `${window.location.origin}/slideshow?${params.toString()}`;
    },
    [source, categoryId, customIds, intervalSec, cyclePages],
  );

  const startSlideshow = useCallback(
    (tryFullscreen: boolean) => {
      if (deck.length === 0) {
        toast.error("Select at least one report to start the slideshow.");
        return;
      }
      slideGenRef.current += 1;
      advancingRef.current = false;
      setSlideIndex(0);
      setSecondsLeft(intervalSec);
      setPaused(false);
      setHudVisible(true);
      setPbiReady(false);
      setPbiPages({ names: [], activeIndex: 0 });
      setPlaying(true);

      if (tryFullscreen) {
        window.setTimeout(() => {
          void stageRef.current?.requestFullscreen?.().catch(() => {});
        }, 50);
      }
    },
    [deck.length, intervalSec],
  );

  const exitSlideshow = useCallback(() => {
    slideGenRef.current += 1;
    advancingRef.current = false;
    setPlaying(false);
    setPaused(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (search.autostart === "1" && !autoStartedRef.current && deck.length > 0) {
      autoStartedRef.current = true;
      startSlideshow(false);
    }
  }, [search.autostart, deck.length, startSlideshow]);

  useEffect(() => {
    const onFsChange = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const revealHud = useCallback(() => {
    setHudVisible(true);
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
      hudTimerRef.current = null;
    }
    if (!paused) {
      hudTimerRef.current = window.setTimeout(() => {
        setHudVisible(false);
      }, 3000);
    }
  }, [paused]);

  useEffect(() => {
    if (!playing) return;
    if (paused) {
      setHudVisible(true);
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
        hudTimerRef.current = null;
      }
      return;
    }
    revealHud();
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
        hudTimerRef.current = null;
      }
    };
  }, [playing, paused, revealHud]);

  const switchReport = useCallback(
    (direction: -1 | 1) => {
      if (deck.length === 0) return;
      slideGenRef.current += 1;
      advancingRef.current = false;
      setPbiReady(false);
      setPbiPages({ names: [], activeIndex: 0 });
      setSlideIndex((curr) => (curr + direction + deck.length) % deck.length);
      setSecondsLeft(intervalSec);
    },
    [deck.length, intervalSec],
  );

  const advance = useCallback(
    (direction: -1 | 1) => {
      if (deck.length === 0 || advancingRef.current) return;

      // Cycle through Power BI report pages before switching reports only when enabled.
      if (cyclePages && configured && pbiReady && pbiPages.names.length > 1) {
        const nextPage = pbiPages.activeIndex + direction;
        if (nextPage >= 0 && nextPage < pbiPages.names.length) {
          const gen = slideGenRef.current;
          advancingRef.current = true;
          void pbiRef.current
            ?.goToPage(direction)
            .then((moved) => {
              if (gen !== slideGenRef.current) return;
              if (moved) {
                setSecondsLeft(intervalSec);
              } else {
                switchReport(direction);
              }
            })
            .finally(() => {
              if (gen === slideGenRef.current) {
                advancingRef.current = false;
              }
            });
          return;
        }
        // Single-report deck with page cycling wraps back to the first/last page.
        if (deck.length === 1) {
          const wrapIndex = direction === 1 ? 0 : pbiPages.names.length - 1;
          void pbiRef.current?.setPageByIndex(wrapIndex);
          setSecondsLeft(intervalSec);
          return;
        }
      }

      switchReport(direction);
    },
    [deck.length, cyclePages, configured, pbiReady, pbiPages, intervalSec, switchReport],
  );

  // Pure countdown tick (no side effects inside the state updater).
  useEffect(() => {
    if (!playing || paused || deck.length === 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, paused, deck.length]);

  // Advance slide once the countdown hits zero.
  useEffect(() => {
    if (!playing || paused || deck.length === 0 || secondsLeft > 0) return;
    advance(1);
  }, [playing, paused, deck.length, secondsLeft, advance]);

  // Mark viewed once per report slide visit.
  const markViewed = p.markViewed;
  const activeReportId = currentReport?.id;
  useEffect(() => {
    if (playing && activeReportId) {
      markViewed(activeReportId);
    }
  }, [playing, activeReportId, markViewed]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void stageRef.current?.requestFullscreen?.().catch(() => {});
    }
  }, []);

  // Keyboard shortcuts during live slideshow.
  useEffect(() => {
    if (!playing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        exitSlideshow();
      } else if (e.key === " ") {
        e.preventDefault();
        setPaused((v) => !v);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        switchReport(1);
        revealHud();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        switchReport(-1);
        revealHud();
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [playing, exitSlideshow, switchReport, revealHud, toggleFullscreen]);

  const handleCopyTvLink = async () => {
    try {
      await navigator.clipboard.writeText(buildShareUrl(true));
      setCopiedLink(true);
      toast.success("TV slideshow link copied");
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Could not copy link to clipboard.");
    }
  };

  const toggleCustomId = (id: string) => {
    setCustomIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const syncQueryPreview = () => {
    void navigate({
      to: ".",
      replace: true,
      search: {
        source,
        ...(source === "category" && categoryId ? { category: categoryId } : {}),
        ...(source === "custom" && customIds.length > 0 ? { ids: customIds.join(",") } : {}),
        interval: String(intervalSec),
        cyclePages: cyclePages ? "1" : "0",
      },
    });
  };

  if (playing && currentReport) {
    const Icon = reportIcon(currentReport);
    const tone = categoryTone(currentReport.categoryId);
    const progressPct = Math.max(
      0,
      Math.min(100, ((intervalSec - secondsLeft) / intervalSec) * 100),
    );
    const activePageName = configured && pbiPages.names[pbiPages.activeIndex];
    const showHud = hudVisible || paused;

    return (
      <div
        ref={stageRef}
        data-testid="tv-slideshow-stage"
        onMouseMove={revealHud}
        onTouchStart={revealHud}
        className="fixed inset-0 z-50 flex flex-col bg-background text-foreground"
      >
        {/* Top slide progress bar */}
        <div className="relative h-1 w-full shrink-0 bg-muted">
          <div
            className="h-full bg-primary transition-[width] duration-700 ease-linear"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Full-bleed report canvas */}
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {configured ? (
            <PowerBiEmbed
              key={currentReport.id}
              ref={pbiRef}
              reportId={currentReport.id}
              title={currentReport.name}
              isAdmin={p.isAdmin}
              onPagesChange={setPbiPages}
              onReadyChange={setPbiReady}
            />
          ) : currentReport.publicEmbedUrl ? (
            <PublicEmbed
              key={`${currentReport.id}-${reloadKey}`}
              title={currentReport.name}
              url={currentReport.publicEmbedUrl}
              onRetry={() => setReloadKey((k) => k + 1)}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center bg-gradient-to-br from-background via-card to-accent/35 p-8 text-center">
              <div
                className={cn(
                  "flex size-20 items-center justify-center rounded-2xl shadow-sm",
                  tone.badge,
                )}
              >
                <Icon className="size-10" />
              </div>
              <p className={cn("mt-6 text-sm font-medium", tone.text)}>
                {p.categoryName(currentReport.categoryId)}
              </p>
              <h1 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {currentReport.name}
              </h1>
              {currentReport.description ? (
                <p className="mt-3 max-w-xl text-base text-muted-foreground">
                  {currentReport.description}
                </p>
              ) : null}
              <p className="mt-5 inline-flex items-center gap-2 rounded-full border bg-background/80 px-4 py-1.5 text-xs text-muted-foreground">
                <PlugZap className="size-3.5 text-primary" />
                {p.companyName(currentReport.companyId)} · Power BI IDs not connected yet
              </p>
            </div>
          )}

          {/* Auto-hiding floating TV control bar */}
          <div
            className={cn(
              "pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-4 transition-opacity duration-300",
              showHud ? "opacity-100" : "opacity-0",
            )}
          >
            <div
              className={cn(
                "pointer-events-auto flex w-full max-w-4xl flex-wrap items-center gap-2 rounded-2xl border bg-card/95 px-3 py-2.5 shadow-xl backdrop-blur-md sm:flex-nowrap sm:gap-3 sm:px-4",
              )}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className={cn("size-2.5 shrink-0 rounded-full", tone.dot)} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {currentReport.name}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {p.companyName(currentReport.companyId)}
                    {activePageName
                      ? pbiPages.names.length > 1
                        ? ` · Page ${pbiPages.activeIndex + 1}/${pbiPages.names.length}: ${activePageName}`
                        : ` · ${activePageName}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                <span className="font-medium text-foreground">
                  {safeIndex + 1} / {deck.length}
                </span>
                <span>·</span>
                <span className="w-8 text-right">{paused ? "Paused" : `${secondsLeft}s`}</span>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  aria-label="Previous report"
                  title="Previous report"
                  onClick={() => switchReport(-1)}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <Button
                  variant="default"
                  size="icon"
                  className="size-9"
                  aria-label={paused ? "Resume slideshow" : "Pause slideshow"}
                  onClick={() => setPaused((v) => !v)}
                >
                  {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  aria-label="Next report"
                  title="Next report"
                  onClick={() => switchReport(1)}
                >
                  <ChevronRight className="size-4" />
                </Button>
                <Button
                  variant={cyclePages ? "secondary" : "ghost"}
                  size="icon"
                  className="size-9"
                  aria-label={cyclePages ? "Stop cycling report pages" : "Cycle report pages"}
                  aria-pressed={cyclePages}
                  title={
                    cyclePages
                      ? "Cycling report pages (click to rotate reports only)"
                      : "Rotating reports only (click to also cycle pages)"
                  }
                  onClick={() => {
                    setCyclePages((v) => !v);
                    setSecondsLeft(intervalSec);
                  }}
                >
                  <Layers className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  aria-label="Refresh report"
                  title="Refresh report"
                  onClick={() => {
                    if (configured) void pbiRef.current?.refresh();
                    else setReloadKey((k) => k + 1);
                  }}
                >
                  <RefreshCw className="size-4" />
                </Button>
                <Select
                  value={String(intervalSec)}
                  onValueChange={(v) => {
                    const next = parseIntervalSeconds(v);
                    setIntervalSec(next);
                    setSecondsLeft(next);
                  }}
                >
                  <SelectTrigger
                    aria-label="Slide interval"
                    className="h-9 w-[68px] text-xs tabular-nums"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INTERVAL_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-9"
                  aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  onClick={toggleFullscreen}
                >
                  {fullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1 px-2.5"
                  onClick={exitSlideshow}
                >
                  <X className="size-4" />
                  <span className="hidden sm:inline">Exit</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="TV Slideshow"
        description="Auto-rotate Power BI reports in fullscreen for boardrooms, management reviews, and office screens."
        actions={
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Button
              variant="outline"
              className="h-10 flex-1 sm:h-9 sm:flex-none"
              disabled={deck.length === 0}
              onClick={() => void handleCopyTvLink()}
            >
              {copiedLink ? (
                <Check className="size-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Link2 className="size-4" />
              )}
              {copiedLink ? "Copied" : "Copy TV link"}
            </Button>
            <Button
              className="h-10 flex-1 sm:h-9 sm:flex-none"
              disabled={deck.length === 0}
              onClick={() => {
                syncQueryPreview();
                startSlideshow(true);
              }}
            >
              <Tv className="size-4" />
              Start slideshow
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="space-y-4 rounded-xl border bg-card p-4 shadow-(--shadow-card) sm:p-5">
          <div>
            <Label className="text-sm font-semibold text-foreground">Which reports to rotate</Label>
            <ToggleGroup
              type="single"
              variant="outline"
              value={source}
              onValueChange={(v) => {
                if (v === "favourites" || v === "all" || v === "category" || v === "custom") {
                  setSource(v);
                }
              }}
              className="mt-2.5 grid w-full grid-cols-2 gap-1.5 sm:grid-cols-4"
            >
              <ToggleGroupItem value="favourites" className="h-10 text-xs sm:h-9 sm:text-sm">
                Favourites ({favouriteReports.length})
              </ToggleGroupItem>
              <ToggleGroupItem value="all" className="h-10 text-xs sm:h-9 sm:text-sm">
                All ({p.scopedReports.length})
              </ToggleGroupItem>
              <ToggleGroupItem value="category" className="h-10 text-xs sm:h-9 sm:text-sm">
                Category
              </ToggleGroupItem>
              <ToggleGroupItem value="custom" className="h-10 text-xs sm:h-9 sm:text-sm">
                Custom ({customIds.length})
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          {source === "category" ? (
            <div className="space-y-1.5">
              <Label htmlFor="tv-category">Category</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger id="tv-category" className="h-10 sm:h-9">
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  {p.categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({p.scopedReports.filter((r) => r.categoryId === c.id).length})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {source === "custom" ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    aria-label="Filter reports for slideshow"
                    placeholder="Search reports…"
                    className="h-9 pl-9 text-sm"
                    value={customQuery}
                    onChange={(e) => setCustomQuery(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 text-xs"
                  onClick={() => setCustomIds(p.accessibleReports.map((r) => r.id))}
                >
                  Select all
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 text-xs"
                  onClick={() => setCustomIds([])}
                >
                  Clear
                </Button>
              </div>
              <div className="max-h-72 divide-y overflow-y-auto rounded-lg border">
                {filteredCustomCandidates.map((r) => {
                  const checked = customIds.includes(r.id);
                  const tone = categoryTone(r.categoryId);
                  return (
                    <label
                      key={r.id}
                      className="flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted/40"
                    >
                      <Checkbox checked={checked} onCheckedChange={() => toggleCustomId(r.id)} />
                      <span className={cn("size-2 shrink-0 rounded-full", tone.dot)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{r.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {p.categoryName(r.categoryId)} · {p.companyName(r.companyId)}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Queue preview ({deck.length} {deck.length === 1 ? "report" : "reports"})
              </p>
              {deck.length > 0 ? (
                <div className="max-h-72 divide-y overflow-y-auto rounded-lg border">
                  {deck.map((r, idx) => {
                    const tone = categoryTone(r.categoryId);
                    const hasSource = Boolean(
                      (r.workspaceId && r.powerBiReportId) || r.publicEmbedUrl,
                    );
                    return (
                      <div key={r.id} className="flex items-center gap-3 px-3 py-2.5">
                        <span className="w-5 shrink-0 text-xs tabular-nums text-muted-foreground">
                          {idx + 1}
                        </span>
                        <span className={cn("size-2 shrink-0 rounded-full", tone.dot)} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">{r.name}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {p.categoryName(r.categoryId)} · {p.companyName(r.companyId)}
                          </p>
                        </div>
                        {!hasSource ? (
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            Title slide
                          </span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <EmptyState
                  title={
                    source === "favourites"
                      ? "No starred reports yet"
                      : "No reports match this selection"
                  }
                  hint={
                    source === "favourites"
                      ? "Star reports you want on your TV loop, or switch to All reports."
                      : "Choose another category or switch to Custom selection."
                  }
                  action={
                    <Button asChild variant="outline" size="sm">
                      <Link to="/reports">Browse reports</Link>
                    </Button>
                  }
                />
              )}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <section className="space-y-4 rounded-xl border bg-card p-4 shadow-(--shadow-card) sm:p-5">
            <h2 className="text-base font-semibold text-foreground">Playback settings</h2>
            <div className="space-y-1.5">
              <Label htmlFor="tv-interval">Time per slide</Label>
              <Select
                value={String(intervalSec)}
                onValueChange={(v) => setIntervalSec(parseIntervalSeconds(v))}
              >
                <SelectTrigger id="tv-interval" className="h-10 sm:h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INTERVAL_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={String(opt.value)}>
                      {opt.label} per slide
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-start justify-between gap-3 pt-1">
              <span>
                <span className="block text-sm font-medium text-foreground">
                  Cycle report pages
                </span>
                <span className="block text-xs text-muted-foreground">
                  Off by default to rotate directly between reports. Turn on to step through every
                  tab first.
                </span>
              </span>
              <Switch checked={cyclePages} onCheckedChange={setCyclePages} />
            </label>
          </section>

          <section className="rounded-xl border bg-muted/30 p-4 text-xs leading-relaxed text-muted-foreground">
            <p className="font-semibold text-foreground">Wallboard shortcuts</p>
            <ul className="mt-2 space-y-1.5">
              <li>
                <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono">Space</kbd>{" "}
                Pause or resume rotation
              </li>
              <li>
                <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono">←</kbd>{" "}
                <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono">→</kbd>{" "}
                Previous or next report
              </li>
              <li>
                <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono">F</kbd> Toggle
                fullscreen
              </li>
              <li>
                <kbd className="rounded border bg-background px-1.5 py-0.5 font-mono">Esc</kbd> Exit
                slideshow
              </li>
            </ul>
            <p className="mt-3">
              Use <span className="font-medium text-foreground">Copy TV link</span> to bookmark an
              auto-starting URL on a boardroom display.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
