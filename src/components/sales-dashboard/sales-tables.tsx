import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useMemo, useState } from "react";

import {
  formatCases,
  formatInr,
  formatInrCompact,
  formatNumber,
  formatPostingDate,
  type CustomerSummary,
  type DimensionRow,
  type InvoiceSummary,
  type SkuSummary,
} from "@/lib/sales-register";
import { cn } from "@/lib/utils";

type TableTab = "customers" | "skus" | "invoices" | "sites";
type SortDir = "asc" | "desc";

interface SalesTablesProps {
  customers: CustomerSummary[];
  skus: SkuSummary[];
  invoices: InvoiceSummary[];
  sites: DimensionRow[];
}

export function SalesTables({ customers, skus, invoices, sites }: SalesTablesProps) {
  const [tab, setTab] = useState<TableTab>("customers");
  const [sortKey, setSortKey] = useState<
    "totalAmount" | "unitCases" | "taxableAmount" | "sharePct"
  >("totalAmount");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [showAll, setShowAll] = useState(false);

  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortedCustomers = useMemo(() => {
    const dir = sortDir === "desc" ? -1 : 1;
    return [...customers].sort((a, b) => (a[sortKey] - b[sortKey]) * dir);
  }, [customers, sortKey, sortDir]);

  const sortedSkus = useMemo(() => {
    const dir = sortDir === "desc" ? -1 : 1;
    return [...skus].sort((a, b) => (a[sortKey] - b[sortKey]) * dir);
  }, [skus, sortKey, sortDir]);

  const sortedInvoices = useMemo(() => {
    const dir = sortDir === "desc" ? -1 : 1;
    const key = sortKey === "sharePct" ? "totalAmount" : sortKey;
    return [...invoices].sort((a, b) => (a[key] - b[key]) * dir);
  }, [invoices, sortKey, sortDir]);

  const sortedSites = useMemo(() => {
    const dir = sortDir === "desc" ? -1 : 1;
    return [...sites].sort((a, b) => (a[sortKey] - b[sortKey]) * dir);
  }, [sites, sortKey, sortDir]);

  const limit = showAll ? 250 : 12;

  const tabs: { id: TableTab; label: string; count: number }[] = [
    { id: "customers", label: "Top Accounts", count: customers.length },
    { id: "skus", label: "Top SKUs", count: skus.length },
    { id: "invoices", label: "Invoice Register", count: invoices.length },
    { id: "sites", label: "Plants / Sites", count: sites.length },
  ];

  const activeTotalCount =
    tab === "customers"
      ? sortedCustomers.length
      : tab === "skus"
        ? sortedSkus.length
        : tab === "invoices"
          ? sortedInvoices.length
          : sortedSites.length;

  const SortButton = ({
    label,
    column,
    className,
  }: {
    label: string;
    column: typeof sortKey;
    className?: string;
  }) => {
    const active = sortKey === column;
    return (
      <button
        type="button"
        onClick={() => toggleSort(column)}
        className={cn(
          "inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground",
          active && "text-foreground",
          className,
        )}
      >
        <span>{label}</span>
        {active ? (
          sortDir === "desc" ? (
            <ArrowDown className="size-3" />
          ) : (
            <ArrowUp className="size-3" />
          )
        ) : (
          <ArrowUpDown className="size-3 opacity-50" />
        )}
      </button>
    );
  };

  return (
    <section aria-label="Detailed sales tables" className="rounded-lg border border-border bg-card">
      {/* Tab bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div
          role="tablist"
          aria-label="Sales breakdown tables"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto"
        >
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => {
                setTab(item.id);
                setShowAll(false);
              }}
              className={cn(
                "whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors max-md:min-h-[40px]",
                tab === item.id
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {item.label}{" "}
              <span
                className={cn(
                  "ml-1 tabular-nums",
                  tab === item.id ? "text-primary-foreground/80" : "text-muted-foreground",
                )}
              >
                {item.count}
              </span>
            </button>
          ))}
        </div>
        <p className="text-xs tabular-nums text-muted-foreground">
          Showing {Math.min(limit, activeTotalCount)} of {activeTotalCount}
        </p>
      </div>

      {/* Empty state */}
      {activeTotalCount === 0 ? (
        <div className="px-5 py-12 text-center text-sm text-muted-foreground">
          No records match the current filters. Adjust your search or reset filters to view rows.
        </div>
      ) : null}

      {/* CUSTOMERS */}
      {tab === "customers" && sortedCustomers.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th className="px-5 py-2.5 font-medium text-muted-foreground">Customer</th>
                  <th className="px-3 py-2.5 font-medium text-muted-foreground">Location</th>
                  <th className="px-3 py-2.5 font-medium text-muted-foreground">Channel</th>
                  <th className="px-3 py-2.5 text-right font-medium text-muted-foreground">Inv</th>
                  <th className="px-3 py-2.5 text-right">
                    <SortButton label="Unit Cases" column="unitCases" />
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <SortButton label="Taxable" column="taxableAmount" />
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <SortButton label="Invoice Value" column="totalAmount" />
                  </th>
                  <th className="px-5 py-2.5 text-right">
                    <SortButton label="Share" column="sharePct" />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sortedCustomers.slice(0, limit).map((c) => (
                  <tr key={c.customerNo} className="transition-colors hover:bg-muted/40">
                    <td className="px-5 py-2.5">
                      <p className="max-w-[280px] truncate font-medium text-foreground">
                        {c.customerName}
                      </p>
                      <p className="text-[11px] tabular-nums text-muted-foreground">
                        {c.customerNo} · {c.cciGroup}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {c.city}, {c.state}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{c.channel}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                      {c.invoiceCount}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                      {formatCases(c.unitCases)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                      {formatInr(c.taxableAmount, 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums text-foreground">
                      {formatInr(c.totalAmount, 0)}
                    </td>
                    <td className="px-5 py-2.5 text-right tabular-nums text-muted-foreground">
                      {c.sharePct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-border md:hidden">
            {sortedCustomers.slice(0, limit).map((c) => (
              <li key={c.customerNo} className="space-y-1 px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {c.customerName}
                  </p>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                    {formatInrCompact(c.totalAmount)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {c.city}, {c.state} · {c.channel}
                  </span>
                  <span className="tabular-nums">
                    {c.invoiceCount} inv · {formatCases(c.unitCases)} UC · {c.sharePct.toFixed(1)}%
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {/* SKUs */}
      {tab === "skus" && sortedSkus.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th className="px-5 py-2.5 font-medium text-muted-foreground">SKU / Item</th>
                  <th className="px-3 py-2.5 font-medium text-muted-foreground">Brand</th>
                  <th className="px-3 py-2.5 font-medium text-muted-foreground">Pack</th>
                  <th className="px-3 py-2.5 text-right font-medium text-muted-foreground">Qty</th>
                  <th className="px-3 py-2.5 text-right">
                    <SortButton label="Unit Cases" column="unitCases" />
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <SortButton label="Taxable" column="taxableAmount" />
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <SortButton label="Invoice Value" column="totalAmount" />
                  </th>
                  <th className="px-5 py-2.5 text-right">
                    <SortButton label="Share" column="sharePct" />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sortedSkus.slice(0, limit).map((s) => (
                  <tr key={s.itemId} className="transition-colors hover:bg-muted/40">
                    <td className="px-5 py-2.5">
                      <p className="max-w-[300px] truncate font-medium text-foreground">
                        {s.itemName}
                      </p>
                      <p className="text-[11px] tabular-nums text-muted-foreground">
                        {s.itemId} · {s.itemType}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{s.brand}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {s.packType} · {s.packSize}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                      {formatNumber(s.qty)}{" "}
                      <span className="text-[11px] text-muted-foreground">{s.uom}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                      {formatCases(s.unitCases)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                      {formatInr(s.taxableAmount, 0)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums text-foreground">
                      {formatInr(s.totalAmount, 0)}
                    </td>
                    <td className="px-5 py-2.5 text-right tabular-nums text-muted-foreground">
                      {s.sharePct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-border md:hidden">
            {sortedSkus.slice(0, limit).map((s) => (
              <li key={s.itemId} className="space-y-1 px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {s.itemName}
                  </p>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                    {formatInrCompact(s.totalAmount)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>
                    {s.brand} · {s.packType} {s.packSize}
                  </span>
                  <span className="tabular-nums">
                    {formatNumber(s.qty)} {s.uom} · {s.sharePct.toFixed(1)}%
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {/* INVOICES */}
      {tab === "invoices" && sortedInvoices.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th className="px-5 py-2.5 font-medium text-muted-foreground">Invoice</th>
                  <th className="px-3 py-2.5 font-medium text-muted-foreground">Customer</th>
                  <th className="px-3 py-2.5 font-medium text-muted-foreground">Location</th>
                  <th className="px-3 py-2.5 text-right font-medium text-muted-foreground">
                    Lines
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <SortButton label="Unit Cases" column="unitCases" />
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    <SortButton label="Taxable" column="taxableAmount" />
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium text-muted-foreground">GST</th>
                  <th className="px-5 py-2.5 text-right">
                    <SortButton label="Total" column="totalAmount" />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sortedInvoices.slice(0, limit).map((inv) => (
                  <tr key={inv.invoiceId} className="transition-colors hover:bg-muted/40">
                    <td className="px-5 py-2.5">
                      <p className="font-mono text-[11px] font-medium text-foreground">
                        {inv.invoiceId}
                        {inv.hasAnomaly ? (
                          <span className="ml-1.5 font-sans text-[10px] font-medium text-amber-700 dark:text-amber-400">
                            (rate/1000)
                          </span>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatPostingDate(inv.postingDate)}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="max-w-[260px] truncate text-foreground">{inv.customerName}</p>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {inv.city}, {inv.state}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                      {inv.lineCount}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                      {formatCases(inv.unitCases)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                      {formatInr(inv.taxableAmount, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                      {formatInr(inv.gstAmount, 2)}
                    </td>
                    <td className="px-5 py-2.5 text-right font-medium tabular-nums text-foreground">
                      {formatInr(inv.totalAmount, 2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-border md:hidden">
            {sortedInvoices.slice(0, limit).map((inv) => (
              <li key={inv.invoiceId} className="space-y-1 px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs font-semibold text-foreground">
                      {inv.invoiceId}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{inv.customerName}</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                    {formatInrCompact(inv.totalAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {inv.city}, {inv.state}
                  </span>
                  <span className="tabular-nums">
                    {inv.lineCount} lines · {formatCases(inv.unitCases)} UC
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {/* SITES */}
      {tab === "sites" && sortedSites.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40">
              <tr>
                <th className="px-5 py-2.5 font-medium text-muted-foreground">Plant / Site Name</th>
                <th className="px-3 py-2.5 text-right font-medium text-muted-foreground">Lines</th>
                <th className="px-3 py-2.5 text-right font-medium text-muted-foreground">Inv</th>
                <th className="px-3 py-2.5 text-right">
                  <SortButton label="Unit Cases" column="unitCases" />
                </th>
                <th className="px-3 py-2.5 text-right">
                  <SortButton label="Taxable" column="taxableAmount" />
                </th>
                <th className="px-3 py-2.5 text-right">
                  <SortButton label="Invoice Value" column="totalAmount" />
                </th>
                <th className="px-5 py-2.5 text-right">
                  <SortButton label="Share" column="sharePct" />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sortedSites.slice(0, limit).map((site) => (
                <tr key={site.name} className="transition-colors hover:bg-muted/40">
                  <td className="px-5 py-2.5 font-medium text-foreground">{site.name}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                    {site.lineCount}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                    {site.invoiceCount}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-foreground">
                    {formatCases(site.unitCases)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">
                    {formatInr(site.taxableAmount, 0)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums text-foreground">
                    {formatInr(site.totalAmount, 0)}
                  </td>
                  <td className="px-5 py-2.5 text-right tabular-nums text-muted-foreground">
                    {site.sharePct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {/* Expand footer */}
      {activeTotalCount > 12 ? (
        <div className="border-t border-border px-5 py-2.5 text-center">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="text-xs font-medium text-primary transition-colors hover:underline"
          >
            {showAll ? "Show top 12 only" : `Show all ${activeTotalCount} records`}
          </button>
        </div>
      ) : null}
    </section>
  );
}
