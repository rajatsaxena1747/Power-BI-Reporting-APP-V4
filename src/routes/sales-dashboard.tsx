import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, Download, RotateCcw, Search, Upload, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { SalesCharts } from "@/components/sales-dashboard/sales-charts";
import { SalesKpiStrip } from "@/components/sales-dashboard/sales-kpi-strip";
import { SalesTables } from "@/components/sales-dashboard/sales-tables";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COCA_COLA_SALES_SEED, DEFAULT_SALES_SOURCE_LABEL } from "@/lib/coca-cola-sales-seed";
import {
  buildCustomerSummaries,
  buildInvoiceSummaries,
  buildPackMatrix,
  buildSkuSummaries,
  computeSalesSummary,
  DEFAULT_SALES_FILTERS,
  filterSalesLines,
  formatInrCompact,
  formatPostingDate,
  groupByDimension,
  parseSaleRegisterCsv,
  salesLinesToCsv,
  type SalesFilters,
  type SalesLineItem,
} from "@/lib/sales-register";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/sales-dashboard")({
  head: () => ({
    meta: [
      { title: "Coca-Cola Sales Dashboard | Enterprise Reporting Portal" },
      {
        name: "description",
        content:
          "Executive sales analytics dashboard built from the Coca-Cola India Sale Register CSV.",
      },
    ],
  }),
  component: SalesDashboardPage,
});

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function SalesDashboardPage() {
  const [sourceLines, setSourceLines] = useState<SalesLineItem[]>(COCA_COLA_SALES_SEED);
  const [sourceLabel, setSourceLabel] = useState<string>(DEFAULT_SALES_SOURCE_LABEL);
  const [isCustomDataset, setIsCustomDataset] = useState(false);
  const [filters, setFilters] = useState<SalesFilters>(DEFAULT_SALES_FILTERS);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filterOptions = useMemo(
    () => ({
      states: uniqueSorted(sourceLines.map((l) => l.state)),
      brands: uniqueSorted(sourceLines.map((l) => l.brand)),
      channels: uniqueSorted(sourceLines.map((l) => l.channel)),
      categories: uniqueSorted(sourceLines.map((l) => l.brandCategory)),
      areaTypes: uniqueSorted(sourceLines.map((l) => l.areaType)),
      sites: uniqueSorted(sourceLines.map((l) => l.siteName)),
    }),
    [sourceLines],
  );

  const filteredLines = useMemo(
    () => filterSalesLines(sourceLines, filters),
    [sourceLines, filters],
  );

  const summary = useMemo(() => computeSalesSummary(filteredLines), [filteredLines]);
  const brandData = useMemo(() => groupByDimension(filteredLines, (l) => l.brand), [filteredLines]);
  const categoryData = useMemo(
    () => groupByDimension(filteredLines, (l) => l.brandCategory),
    [filteredLines],
  );
  const stateData = useMemo(() => groupByDimension(filteredLines, (l) => l.state), [filteredLines]);
  const channelData = useMemo(
    () => groupByDimension(filteredLines, (l) => l.channel),
    [filteredLines],
  );
  const cciGroupData = useMemo(
    () => groupByDimension(filteredLines, (l) => l.cciGroup),
    [filteredLines],
  );
  const siteData = useMemo(
    () => groupByDimension(filteredLines, (l) => l.siteName),
    [filteredLines],
  );
  const packMatrix = useMemo(() => buildPackMatrix(filteredLines), [filteredLines]);
  const customerSummaries = useMemo(() => buildCustomerSummaries(filteredLines), [filteredLines]);
  const skuSummaries = useMemo(() => buildSkuSummaries(filteredLines), [filteredLines]);
  const invoiceSummaries = useMemo(() => buildInvoiceSummaries(filteredLines), [filteredLines]);

  const hasActiveFilters =
    filters.state !== "all" ||
    filters.brand !== "all" ||
    filters.channel !== "all" ||
    filters.category !== "all" ||
    filters.areaType !== "all" ||
    filters.site !== "all" ||
    filters.search.trim() !== "";

  const postingDateLabel = useMemo(() => {
    const dates = summary.postingDates;
    if (dates.length === 0) return "No dates";
    if (dates.length === 1) return formatPostingDate(dates[0] ?? "");
    return `${formatPostingDate(dates[0] ?? "")} – ${formatPostingDate(dates[dates.length - 1] ?? "")}`;
  }, [summary.postingDates]);

  const updateFilter = <K extends keyof SalesFilters>(key: K, value: SalesFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetFilters = () => {
    setFilters((prev) => ({ ...DEFAULT_SALES_FILTERS, scope: prev.scope }));
  };

  const handleUploadCsv = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSaleRegisterCsv(text);
      if (parsed.length === 0) {
        toast.error("No valid invoice lines were found in that CSV.");
        return;
      }
      setSourceLines(parsed);
      setSourceLabel(file.name);
      setIsCustomDataset(true);
      setFilters(DEFAULT_SALES_FILTERS);
      toast.success(`Loaded ${parsed.length} invoice lines from ${file.name}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not parse the uploaded CSV.");
    }
  };

  const handleExportCsv = () => {
    if (filteredLines.length === 0) {
      toast.error("No filtered rows to export.");
      return;
    }
    const csv = salesLinesToCsv(filteredLines);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `coca-cola-sales-filtered-${filteredLines.length}-lines.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredLines.length} lines to CSV.`);
  };

  const handleRestoreDefault = () => {
    setSourceLines(COCA_COLA_SALES_SEED);
    setSourceLabel(DEFAULT_SALES_SOURCE_LABEL);
    setIsCustomDataset(false);
    setFilters(DEFAULT_SALES_FILTERS);
    toast.success("Restored uploaded Coca-Cola Sale Register dataset.");
  };

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-border pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium tracking-wide text-primary uppercase">
            <span>The Coca-Cola Company</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">SLMG Beverages Sale Register</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
            Executive Sales Dashboard
          </h1>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground sm:text-sm">
            Posting Date: {postingDateLabel} · {summary.invoiceCount} invoices ·{" "}
            {summary.customerCount} accounts · {summary.lineCount} lines · Source: {sourceLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scope Toggle */}
          <div
            role="group"
            aria-label="Line item scope"
            className="inline-flex rounded-md border border-border bg-muted/50 p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => updateFilter("scope", "all")}
              className={cn(
                "whitespace-nowrap shrink-0 rounded-sm px-3 py-1.5 font-medium transition-colors max-md:min-h-[38px]",
                filters.scope === "all"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              All Lines ({sourceLines.length})
            </button>
            <button
              type="button"
              onClick={() => updateFilter("scope", "fg")}
              className={cn(
                "whitespace-nowrap shrink-0 rounded-sm px-3 py-1.5 font-medium transition-colors max-md:min-h-[38px]",
                filters.scope === "fg"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Finished Goods
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => void handleUploadCsv(e)}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="whitespace-nowrap shrink-0 max-md:min-h-[42px]"
          >
            <Upload className="size-3.5" />
            Upload CSV
          </Button>
          <Button
            size="sm"
            onClick={handleExportCsv}
            className="whitespace-nowrap shrink-0 max-md:min-h-[42px]"
          >
            <Download className="size-3.5" />
            Export CSV
          </Button>
          {isCustomDataset ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleRestoreDefault}
              className="whitespace-nowrap shrink-0 max-md:min-h-[42px]"
            >
              <RotateCcw className="size-3.5" />
              Restore default
            </Button>
          ) : null}
        </div>
      </header>

      {/* Filter Bar */}
      <section
        aria-label="Dashboard filters"
        className="flex flex-col gap-2.5 rounded-lg border border-border bg-card p-3 sm:p-3.5"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div className="relative sm:col-span-2 lg:col-span-2 xl:col-span-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={filters.search}
              onChange={(e) => updateFilter("search", e.target.value)}
              placeholder="Search invoice, customer, SKU, city…"
              aria-label="Search sales records"
              className="h-9 pl-8 text-xs max-md:h-11 max-md:text-sm"
            />
          </div>

          <FilterSelect
            label="State"
            value={filters.state}
            options={filterOptions.states}
            onChange={(v) => updateFilter("state", v)}
          />
          <FilterSelect
            label="Brand"
            value={filters.brand}
            options={filterOptions.brands}
            onChange={(v) => updateFilter("brand", v)}
          />
          <FilterSelect
            label="Category"
            value={filters.category}
            options={filterOptions.categories}
            onChange={(v) => updateFilter("category", v)}
          />
          <FilterSelect
            label="Channel"
            value={filters.channel}
            options={filterOptions.channels}
            onChange={(v) => updateFilter("channel", v)}
          />
          <FilterSelect
            label="Area Type"
            value={filters.areaType}
            options={filterOptions.areaTypes}
            onChange={(v) => updateFilter("areaType", v)}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect
              label="Site / Plant"
              value={filters.site}
              options={filterOptions.sites}
              onChange={(v) => updateFilter("site", v)}
              compact
            />
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-muted"
              >
                <X className="size-3" />
                Reset filters
              </button>
            ) : null}
          </div>
          <span className="tabular-nums">
            Showing {filteredLines.length} of {sourceLines.length} lines ·{" "}
            {formatInrCompact(summary.totalAmount)} total
          </span>
        </div>
      </section>

      {/* Data Quality Note for ERP per-1,000 Job Work Anomaly */}
      {summary.anomalyLines.length > 0 ? (
        <aside
          aria-label="Data quality notice"
          className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/8 px-4 py-3 text-xs text-foreground"
        >
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <div className="min-w-0 leading-relaxed">
            <p className="font-semibold">
              ERP per-1,000 rate normalization applied ({summary.anomalyLines.length}{" "}
              {summary.anomalyLines.length === 1 ? "line" : "lines"})
            </p>
            <p className="mt-0.5 text-muted-foreground">
              Invoice {summary.anomalyLines.map((a) => a.invoiceId).join(", ")} stores per-1,000 Job
              Work rates inside the raw <code className="font-mono text-[11px]">lineamount</code>{" "}
              column. All dashboard figures use authoritative{" "}
              <code className="font-mono text-[11px]">taxableamount</code> and{" "}
              <code className="font-mono text-[11px]">totalamount</code> values, keeping totals
              reconciled to the paisa.
            </p>
          </div>
        </aside>
      ) : null}

      {/* KPI Strip */}
      <SalesKpiStrip summary={summary} />

      {/* Interactive Recharts Grid */}
      <SalesCharts
        brandData={brandData}
        categoryData={categoryData}
        stateData={stateData}
        channelData={channelData}
        cciGroupData={cciGroupData}
        packMatrix={packMatrix}
        summary={summary}
        activeBrand={filters.brand}
        activeState={filters.state}
        activeChannel={filters.channel}
        onSelectBrand={(b) => updateFilter("brand", b)}
        onSelectState={(s) => updateFilter("state", s)}
        onSelectChannel={(c) => updateFilter("channel", c)}
      />

      {/* Operational Breakdown Tables */}
      <SalesTables
        customers={customerSummaries}
        skus={skuSummaries}
        invoices={invoiceSummaries}
        sites={siteData}
      />
    </div>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
  compact = false,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  compact?: boolean;
}) {
  return (
    <select
      aria-label={`Filter by ${label}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "rounded-md border border-input bg-background px-2.5 text-xs text-foreground transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
        compact ? "h-8 max-w-[260px]" : "h-9 w-full max-md:h-11 max-md:text-sm",
      )}
    >
      <option value="all">All {label}s</option>
      {options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </select>
  );
}
