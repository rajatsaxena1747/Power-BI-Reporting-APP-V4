import { FileText, IndianRupee, Package, ReceiptText } from "lucide-react";

import {
  formatCases,
  formatInr,
  formatInrCompact,
  formatNumber,
  type SalesSummary,
} from "@/lib/sales-register";

interface SalesKpiStripProps {
  summary: SalesSummary;
}

export function SalesKpiStrip({ summary }: SalesKpiStripProps) {
  const cards = [
    {
      label: "Total Invoice Value",
      value: formatInrCompact(summary.totalAmount),
      exact: formatInr(summary.totalAmount, 0),
      detail: `Taxable base ${formatInrCompact(summary.taxableAmount)}`,
      icon: IndianRupee,
    },
    {
      label: "Volume Dispatched",
      value: `${formatCases(summary.totalUnitCases)} UC`,
      exact: `${formatNumber(summary.totalCases)} physical cases`,
      detail: `${summary.skuCount} active SKUs across ${summary.lineCount} lines`,
      icon: Package,
    },
    {
      label: "Invoices & Accounts",
      value: `${formatNumber(summary.invoiceCount)}`,
      exact: `${formatNumber(summary.customerCount)} unique accounts`,
      detail: `Avg invoice ${formatInrCompact(summary.avgInvoiceValue)}`,
      icon: FileText,
    },
    {
      label: "Total GST & Discounts",
      value: formatInrCompact(summary.totalGst),
      exact: `Disc. ${formatInrCompact(summary.totalDiscount)} (${summary.effectiveDiscountPct.toFixed(1)}%)`,
      detail: `SGST+CGST ${formatInrCompact(summary.sgstAmt + summary.cgstAmt)} · IGST ${formatInrCompact(summary.igstAmt)}`,
      icon: ReceiptText,
    },
  ];

  return (
    <section
      aria-label="Key sales metrics"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="flex flex-col justify-between rounded-lg border border-border bg-card p-4 transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {card.label}
              </p>
              <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </div>
            <div className="mt-2.5">
              <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                {card.value}
              </p>
              <p className="mt-1 text-xs font-medium tabular-nums text-foreground/80">
                {card.exact}
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{card.detail}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}
