import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  formatCases,
  formatInr,
  formatInrCompact,
  formatNumber,
  type DimensionRow,
  type PackMatrixRow,
  type SalesSummary,
} from "@/lib/sales-register";
import { cn } from "@/lib/utils";

const BRAND_ACCENT = "#E41E2B";

const CATEGORY_PALETTE = [
  "#E41E2B", // Coca-Cola Crimson
  "#334155", // Slate 700
  "#0F766E", // Deep Teal
  "#B45309", // Burnished Amber
  "#64748B", // Muted Slate
  "#94A3B8", // Light Slate
];

const PACK_COLORS = {
  CAN: "#E41E2B",
  PET: "#334155",
  ASSP: "#0F766E",
  BIB: "#B45309",
  OTHER: "#94A3B8",
} as const;

interface SalesChartsProps {
  brandData: DimensionRow[];
  categoryData: DimensionRow[];
  stateData: DimensionRow[];
  channelData: DimensionRow[];
  cciGroupData: DimensionRow[];
  packMatrix: PackMatrixRow[];
  summary: SalesSummary;
  activeBrand: string;
  activeState: string;
  activeChannel: string;
  onSelectBrand: (brand: string) => void;
  onSelectState: (state: string) => void;
  onSelectChannel: (channel: string) => void;
}

interface ChartCardProps {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

function ChartCard({ title, subtitle, action, children, className }: ChartCardProps) {
  return (
    <div
      className={cn("flex flex-col rounded-lg border border-border bg-card p-4 sm:p-5", className)}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        </div>
        {action}
      </div>
      <div className="min-h-[260px] w-full flex-1">{children}</div>
    </div>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex h-[260px] items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
      {message}
    </div>
  );
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: DimensionRow;
}

function DimensionTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-sm">
      <p className="font-semibold text-foreground">{row.name}</p>
      <div className="mt-1.5 space-y-0.5 tabular-nums">
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Invoice Value</span>
          <span className="font-medium text-foreground">{formatInr(row.totalAmount, 0)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Taxable Base</span>
          <span>{formatInr(row.taxableAmount, 0)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Unit Cases</span>
          <span>{formatCases(row.unitCases)}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground">Share / Invoices</span>
          <span>
            {row.sharePct.toFixed(1)}% · {row.invoiceCount} inv
          </span>
        </div>
      </div>
    </div>
  );
}

interface PackTooltipPayloadItem {
  dataKey?: string;
  value?: number;
  color?: string;
}

function PackMatrixTooltip({
  active,
  label,
  payload,
}: {
  active?: boolean;
  label?: string;
  payload?: PackTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const nonZero = payload.filter((p) => (p.value ?? 0) > 0);
  if (nonZero.length === 0) return null;
  const sum = nonZero.reduce((acc, p) => acc + (p.value ?? 0), 0);
  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-sm">
      <p className="font-semibold text-foreground">{label}</p>
      <div className="mt-1.5 space-y-0.5 tabular-nums">
        {nonZero.map((entry) => (
          <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="inline-block size-2 rounded-xs"
                style={{ backgroundColor: entry.color }}
              />
              {String(entry.dataKey)}
            </span>
            <span className="font-medium text-foreground">
              {formatInrCompact(entry.value ?? 0)}
            </span>
          </div>
        ))}
        <div className="mt-1 flex justify-between gap-4 border-t border-border pt-1 font-medium">
          <span>Total</span>
          <span>{formatInrCompact(sum)}</span>
        </div>
      </div>
    </div>
  );
}

export function SalesCharts({
  brandData,
  categoryData,
  stateData,
  channelData,
  cciGroupData,
  packMatrix,
  summary,
  activeBrand,
  activeState,
  activeChannel,
  onSelectBrand,
  onSelectState,
  onSelectChannel,
}: SalesChartsProps) {
  const [segmentView, setSegmentView] = useState<"channel" | "cci">("channel");

  const activeSegmentData = segmentView === "channel" ? channelData : cciGroupData;
  const grossBeforeDiscount = summary.taxableAmount + summary.totalDiscount;

  const taxRows = [
    {
      label: "Gross Value (Pre-Discount)",
      amount: grossBeforeDiscount,
      color: "#475569",
      note: "Base value before trade discounts",
    },
    {
      label: "Primary & Special Discounts",
      amount: summary.totalDiscount,
      color: "#B45309",
      note: `${summary.effectiveDiscountPct.toFixed(2)}% effective reduction`,
    },
    {
      label: "Net Taxable Value",
      amount: summary.taxableAmount,
      color: "#0F766E",
      note: "Assessable value for GST",
    },
    {
      label: "SGST",
      amount: summary.sgstAmt,
      color: "#64748B",
      note: "State GST collected",
    },
    {
      label: "CGST",
      amount: summary.cgstAmt,
      color: "#64748B",
      note: "Central GST collected",
    },
    {
      label: "IGST",
      amount: summary.igstAmt,
      color: "#94A3B8",
      note: "Inter-state GST collected",
    },
    {
      label: "Total Invoice Value",
      amount: summary.totalAmount,
      color: BRAND_ACCENT,
      note: `${formatNumber(summary.invoiceCount)} invoices billed`,
    },
  ];

  const maxTaxAmount = Math.max(...taxRows.map((r) => r.amount), 1);
  const topBrands = brandData.slice(0, 10);

  return (
    <section aria-label="Sales analytics charts" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Revenue by Brand */}
      <ChartCard
        title="Revenue by Brand"
        subtitle="Click any bar to cross-filter the dashboard"
        className="lg:col-span-7"
        action={
          activeBrand !== "all" ? (
            <button
              type="button"
              onClick={() => onSelectBrand("all")}
              className="whitespace-nowrap shrink-0 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              Clear: {activeBrand}
            </button>
          ) : null
        }
      >
        {topBrands.length === 0 ? (
          <EmptyChart message="No brand rows match the active filters." />
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(260, topBrands.length * 32)}>
            <BarChart
              data={topBrands}
              layout="vertical"
              margin={{ top: 4, right: 20, bottom: 4, left: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
              <XAxis
                type="number"
                tickFormatter={(v: number) => formatInrCompact(v)}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={118}
                tick={{ fontSize: 11, fill: "var(--foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<DimensionTooltip />} cursor={{ fill: "var(--muted)" }} />
              <Bar
                dataKey="totalAmount"
                radius={[0, 4, 4, 0]}
                barSize={20}
                className="cursor-pointer"
                onClick={(entry) => {
                  const name = typeof entry?.name === "string" ? entry.name : "";
                  if (!name) return;
                  onSelectBrand(activeBrand === name ? "all" : name);
                }}
              >
                {topBrands.map((row, idx) => {
                  const isActive = activeBrand === "all" || activeBrand === row.name;
                  return (
                    <Cell
                      key={row.name}
                      fill={idx === 0 || activeBrand === row.name ? BRAND_ACCENT : "#475569"}
                      fillOpacity={
                        isActive ? (idx === 0 || activeBrand === row.name ? 1 : 0.78) : 0.25
                      }
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>

      {/* Category Mix Donut */}
      <ChartCard
        title="Category Mix"
        subtitle="Share of total invoice value by beverage category"
        className="lg:col-span-5"
      >
        {categoryData.length === 0 ? (
          <EmptyChart message="No category data available for current filters." />
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center lg:flex-col xl:flex-row">
            <div className="relative mx-auto h-[210px] w-[210px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="totalAmount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={62}
                    outerRadius={92}
                    paddingAngle={1.5}
                    stroke="var(--card)"
                    strokeWidth={2}
                  >
                    {categoryData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<DimensionTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                  Total
                </span>
                <span className="text-base font-semibold tabular-nums text-foreground">
                  {formatInrCompact(summary.totalAmount)}
                </span>
              </div>
            </div>
            <ul className="min-w-0 flex-1 space-y-2 text-xs">
              {categoryData.map((row, idx) => (
                <li key={row.name} className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2.5 shrink-0 rounded-xs"
                      style={{
                        backgroundColor: CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length],
                      }}
                    />
                    <span className="truncate font-medium text-foreground">{row.name}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {formatInrCompact(row.totalAmount)}
                    </span>{" "}
                    ({row.sharePct.toFixed(1)}%)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </ChartCard>

      {/* Regional State Breakdown */}
      <ChartCard
        title="Revenue by State"
        subtitle="Destination state breakdown — click a bar to filter"
        className="lg:col-span-6"
        action={
          activeState !== "all" ? (
            <button
              type="button"
              onClick={() => onSelectState("all")}
              className="whitespace-nowrap shrink-0 rounded-md border border-border px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              Clear: {activeState}
            </button>
          ) : null
        }
      >
        {stateData.length === 0 ? (
          <EmptyChart message="No state data matches current filters." />
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={stateData} margin={{ top: 10, right: 16, bottom: 8, left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: "var(--foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => formatInrCompact(v)}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<DimensionTooltip />} cursor={{ fill: "var(--muted)" }} />
              <Bar
                dataKey="totalAmount"
                radius={[4, 4, 0, 0]}
                maxBarSize={68}
                className="cursor-pointer"
                onClick={(entry) => {
                  const name = typeof entry?.name === "string" ? entry.name : "";
                  if (!name) return;
                  onSelectState(activeState === name ? "all" : name);
                }}
              >
                {stateData.map((row, idx) => {
                  const isActive = activeState === "all" || activeState === row.name;
                  return (
                    <Cell
                      key={row.name}
                      fill={idx === 0 || activeState === row.name ? BRAND_ACCENT : "#334155"}
                      fillOpacity={isActive ? 1 : 0.25}
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>

      {/* Pack Type × Pack Size */}
      <ChartCard
        title="Pack Size & Format Mix"
        subtitle="Finished goods invoice value across CAN, PET, ASSP, and BIB"
        className="lg:col-span-6"
        action={
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            {(["CAN", "PET", "ASSP", "BIB"] as const).map((k) => (
              <span key={k} className="flex items-center gap-1.5">
                <span
                  className="inline-block size-2 rounded-xs"
                  style={{ backgroundColor: PACK_COLORS[k] }}
                />
                {k}
              </span>
            ))}
          </div>
        }
      >
        {packMatrix.length === 0 ? (
          <EmptyChart message="No Finished Goods pack rows match the active filters." />
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={packMatrix} margin={{ top: 10, right: 16, bottom: 8, left: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="packSize"
                tick={{ fontSize: 11, fill: "var(--foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => formatInrCompact(v)}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<PackMatrixTooltip />} cursor={{ fill: "var(--muted)" }} />
              <Bar dataKey="CAN" stackId="pack" fill={PACK_COLORS.CAN} maxBarSize={52} />
              <Bar dataKey="PET" stackId="pack" fill={PACK_COLORS.PET} maxBarSize={52} />
              <Bar dataKey="ASSP" stackId="pack" fill={PACK_COLORS.ASSP} maxBarSize={52} />
              <Bar dataKey="BIB" stackId="pack" fill={PACK_COLORS.BIB} maxBarSize={52} />
              <Bar
                dataKey="OTHER"
                stackId="pack"
                fill={PACK_COLORS.OTHER}
                radius={[4, 4, 0, 0]}
                maxBarSize={52}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>

      {/* Channel / Account Group Mix */}
      <ChartCard
        title={segmentView === "channel" ? "Channel Mix" : "Account Group Mix (CCI)"}
        subtitle={
          segmentView === "channel"
            ? "Click a channel bar to filter the dashboard"
            : "Invoice value grouped by Coca-Cola account classification"
        }
        className="lg:col-span-6"
        action={
          <div className="inline-flex rounded-md border border-border bg-muted/50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSegmentView("channel")}
              className={cn(
                "whitespace-nowrap rounded-sm px-2.5 py-1 font-medium transition-colors",
                segmentView === "channel"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Channel
            </button>
            <button
              type="button"
              onClick={() => setSegmentView("cci")}
              className={cn(
                "whitespace-nowrap rounded-sm px-2.5 py-1 font-medium transition-colors",
                segmentView === "cci"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              CCI Group
            </button>
          </div>
        }
      >
        {activeSegmentData.length === 0 ? (
          <EmptyChart message="No segment data matches current filters." />
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(260, activeSegmentData.length * 36)}>
            <BarChart
              data={activeSegmentData}
              layout="vertical"
              margin={{ top: 4, right: 20, bottom: 4, left: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
              <XAxis
                type="number"
                tickFormatter={(v: number) => formatInrCompact(v)}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={136}
                tick={{ fontSize: 11, fill: "var(--foreground)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<DimensionTooltip />} cursor={{ fill: "var(--muted)" }} />
              <Bar
                dataKey="totalAmount"
                radius={[0, 4, 4, 0]}
                barSize={22}
                className={segmentView === "channel" ? "cursor-pointer" : ""}
                onClick={(entry) => {
                  if (segmentView !== "channel") return;
                  const name = typeof entry?.name === "string" ? entry.name : "";
                  if (!name) return;
                  onSelectChannel(activeChannel === name ? "all" : name);
                }}
              >
                {activeSegmentData.map((row, idx) => {
                  const isHighlighted =
                    segmentView === "channel" && activeChannel !== "all"
                      ? activeChannel === row.name
                      : true;
                  return (
                    <Cell
                      key={row.name}
                      fill={
                        idx === 0 || (segmentView === "channel" && activeChannel === row.name)
                          ? BRAND_ACCENT
                          : "#0F766E"
                      }
                      fillOpacity={isHighlighted ? 0.9 : 0.25}
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>

      {/* Tax & Discount Financial Bridge */}
      <ChartCard
        title="Tax & Discount Composition"
        subtitle="Reconciliation from gross pre-discount value to net billed amount"
        className="lg:col-span-6"
      >
        <div className="space-y-3 pt-1">
          {taxRows.map((row) => {
            const pct = Math.min(100, (row.amount / maxTaxAmount) * 100);
            const isTotal = row.label === "Total Invoice Value";
            return (
              <div
                key={row.label}
                className={cn("space-y-1", isTotal && "border-t border-border pt-3")}
              >
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span
                    className={cn(
                      "truncate",
                      isTotal ? "font-semibold text-foreground" : "font-medium text-foreground/90",
                    )}
                  >
                    {row.label}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 tabular-nums",
                      isTotal ? "font-semibold text-foreground" : "font-medium text-foreground",
                    )}
                  >
                    {formatInr(row.amount, 2)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-xs bg-muted">
                  <div
                    className="h-full rounded-xs transition-all duration-300"
                    style={{
                      width: `${Math.max(pct, row.amount > 0 ? 1.5 : 0)}%`,
                      backgroundColor: row.color,
                    }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">{row.note}</p>
              </div>
            );
          })}
        </div>
      </ChartCard>
    </section>
  );
}
