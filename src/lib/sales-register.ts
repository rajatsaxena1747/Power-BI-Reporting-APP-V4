/**
 * Pure types, RFC 4180 CSV parser, filtering, and aggregation utilities
 * for Coca-Cola India / SLMG Beverages ERP Sale Register exports.
 *
 * Financial figures always use `taxableAmount` and `totalAmount` rather than
 * `lineAmount`, because ERP Job Work rows store per-1,000 rates directly in
 * `lineAmount`.
 */

export interface SalesLineItem {
  id: string;
  invoiceId: string;
  postingDate: string;
  customerNo: string;
  customerName: string;
  customerGroup: string;
  city: string;
  state: string;
  district: string;
  channel: string;
  cciGroup: string;
  areaType: string;
  siteName: string;
  itemId: string;
  itemName: string;
  itemType: string;
  brand: string;
  brandCategory: string;
  productSegment: string;
  packType: string;
  packSize: string;
  uom: string;
  qty: number;
  unitCases: number;
  unitPrice: number;
  mrp: number;
  lineAmount: number;
  taxableAmount: number;
  sgstAmt: number;
  cgstAmt: number;
  igstAmt: number;
  cessAmt: number;
  discountPrimary: number;
  discountSpecial: number;
  discountSecondary: number;
  schemeDiscount: number;
  totalAmount: number;
  transporterName: string;
  /** True when ERP `lineamount` is >10x `taxableamount` (e.g., per-1,000 rate anomaly). */
  hasLineAmountAnomaly: boolean;
}

export type ScopeMode = "fg" | "all";

export interface SalesFilters {
  scope: ScopeMode;
  state: string;
  brand: string;
  channel: string;
  category: string;
  areaType: string;
  site: string;
  search: string;
}

export const DEFAULT_SALES_FILTERS: SalesFilters = {
  scope: "all",
  state: "all",
  brand: "all",
  channel: "all",
  category: "all",
  areaType: "all",
  site: "all",
  search: "",
};

export interface SalesSummary {
  lineCount: number;
  invoiceCount: number;
  customerCount: number;
  skuCount: number;
  totalAmount: number;
  taxableAmount: number;
  sgstAmt: number;
  cgstAmt: number;
  igstAmt: number;
  cessAmt: number;
  totalGst: number;
  discountPrimary: number;
  discountSpecial: number;
  discountSecondary: number;
  schemeDiscount: number;
  totalDiscount: number;
  effectiveDiscountPct: number;
  totalCases: number;
  totalUnitCases: number;
  avgInvoiceValue: number;
  anomalyLines: SalesLineItem[];
  postingDates: string[];
}

export interface DimensionRow {
  name: string;
  totalAmount: number;
  taxableAmount: number;
  gstAmount: number;
  discountAmount: number;
  unitCases: number;
  cases: number;
  lineCount: number;
  invoiceCount: number;
  sharePct: number;
}

export interface CustomerSummary {
  customerNo: string;
  customerName: string;
  city: string;
  state: string;
  channel: string;
  cciGroup: string;
  invoiceCount: number;
  skuCount: number;
  unitCases: number;
  cases: number;
  taxableAmount: number;
  gstAmount: number;
  discountAmount: number;
  totalAmount: number;
  sharePct: number;
}

export interface SkuSummary {
  itemId: string;
  itemName: string;
  brand: string;
  category: string;
  packType: string;
  packSize: string;
  itemType: string;
  uom: string;
  qty: number;
  unitCases: number;
  taxableAmount: number;
  discountAmount: number;
  totalAmount: number;
  invoiceCount: number;
  sharePct: number;
}

export interface InvoiceSummary {
  invoiceId: string;
  postingDate: string;
  customerName: string;
  city: string;
  state: string;
  siteName: string;
  channel: string;
  lineCount: number;
  unitCases: number;
  taxableAmount: number;
  gstAmount: number;
  discountAmount: number;
  totalAmount: number;
  hasAnomaly: boolean;
}

export interface PackMatrixRow {
  packSize: string;
  CAN: number;
  PET: number;
  ASSP: number;
  BIB: number;
  OTHER: number;
  total: number;
}

/** Format title-cased names consistently (e.g. "UTTAR PRADESH" -> "Uttar Pradesh"). */
export function normalizeTitle(raw: string, fallback = "Unspecified"): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return fallback;
  return cleaned
    .toLowerCase()
    .split(" ")
    .map((word) => {
      if (word === "csd" || word === "bib" || word === "pet" || word === "assp") {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function normalizeDate(raw: string): string {
  const cleaned = raw.trim().split(" ")[0] ?? "";
  return cleaned || "Unspecified";
}

function parseNum(raw: string | undefined): number {
  if (!raw) return 0;
  const n = Number.parseFloat(raw.replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

function cleanStr(raw: string | undefined): string {
  return (raw ?? "").replace(/\s+/g, " ").trim();
}

/** RFC 4180 CSV parser supporting quoted multiline fields and escaped quotes. */
export function parseCsvRows(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" && input[i + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.length > 1 || (r[0] !== undefined && r[0].trim() !== ""));
}

/** Parse a raw ERP Sale Register CSV export into typed `SalesLineItem[]`. */
export function parseSaleRegisterCsv(text: string): SalesLineItem[] {
  const rows = parseCsvRows(text);
  if (rows.length < 2) {
    throw new Error("CSV file must include a header row and at least one data row.");
  }

  const headerRow = rows[0] ?? [];
  const colIndex = new Map<string, number>();
  headerRow.forEach((h, i) => {
    colIndex.set(h.trim().toLowerCase(), i);
  });

  if (!colIndex.has("invoiceid") || !colIndex.has("totalamount")) {
    throw new Error(
      "Expected Sale Register columns (invoiceid, totalamount, taxableamount) were not found.",
    );
  }

  const get = (r: string[], name: string): string => {
    const idx = colIndex.get(name.toLowerCase());
    if (idx === undefined) return "";
    return cleanStr(r[idx]);
  };

  const items: SalesLineItem[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const invoiceId = get(r, "invoiceid");
    if (!invoiceId) continue;

    const itemTypeRaw = get(r, "itemtype") || "Other";
    const lineAmount = parseNum(get(r, "lineamount"));
    const taxableAmount = parseNum(get(r, "taxableamount"));
    const stateRaw = get(r, "tostatename") || get(r, "sourcestate");
    const cityRaw = get(r, "tocity") || get(r, "sourcecity");
    const brandRaw = get(r, "brandname");
    const categoryRaw = get(r, "brandcategorydesc");
    const segmentRaw = get(r, "productsegmentname");
    const packTypeRaw = get(r, "packtypename");
    const packSizeRaw = get(r, "packsize");
    const channelRaw = get(r, "channelname");
    const cciRaw = get(r, "ccigroupname");
    const areaRaw = get(r, "areatypedesc");

    items.push({
      id: `${invoiceId}-${i}`,
      invoiceId,
      postingDate: normalizeDate(get(r, "postingdate")),
      customerNo: get(r, "customerno") || "UNKNOWN",
      customerName: get(r, "customername") || "Unnamed Account",
      customerGroup: get(r, "customergroup") || "Unspecified",
      city: normalizeTitle(cityRaw, "Unspecified"),
      state: normalizeTitle(stateRaw, "Unspecified"),
      district: normalizeTitle(get(r, "districtname"), "Unspecified"),
      channel: channelRaw || "Unspecified",
      cciGroup: cciRaw ? normalizeTitle(cciRaw) : "Unspecified",
      areaType: areaRaw ? normalizeTitle(areaRaw) : "Unspecified",
      siteName: get(r, "sitename") || "Unspecified",
      itemId: get(r, "itemid") || `LINE-${i}`,
      itemName: get(r, "itemname") || "Unnamed Item",
      itemType: itemTypeRaw,
      brand: brandRaw || "Non-FG / Other",
      brandCategory: categoryRaw || "Non-FG / Other",
      productSegment: segmentRaw ? normalizeTitle(segmentRaw) : "Non-FG / Other",
      packType: packTypeRaw || "Other",
      packSize: packSizeRaw || "N/A",
      uom: get(r, "unitofmeasure") || "Unit",
      qty: parseNum(get(r, "quantity")),
      unitCases: parseNum(get(r, "uncs")),
      unitPrice: parseNum(get(r, "unitprice")),
      mrp: parseNum(get(r, "maxretailprice")),
      lineAmount,
      taxableAmount,
      sgstAmt: parseNum(get(r, "sgstutgstamt")),
      cgstAmt: parseNum(get(r, "cgstamt")),
      igstAmt: parseNum(get(r, "igstamt")),
      cessAmt: parseNum(get(r, "ccessamt")),
      discountPrimary: parseNum(get(r, "discountprimary_value")),
      discountSpecial: parseNum(get(r, "discountspecial")),
      discountSecondary: parseNum(get(r, "discount_secondary_value")),
      schemeDiscount: parseNum(get(r, "schemediscount")),
      totalAmount: parseNum(get(r, "totalamount")),
      transporterName: get(r, "transportername") || "Unspecified",
      hasLineAmountAnomaly: taxableAmount > 0 && lineAmount > taxableAmount * 10,
    });
  }

  return items;
}

export function isFinishedGoods(line: SalesLineItem): boolean {
  return line.itemType === "Finish Goods";
}

export function filterSalesLines(lines: SalesLineItem[], filters: SalesFilters): SalesLineItem[] {
  const q = filters.search.trim().toLowerCase();
  return lines.filter((line) => {
    if (filters.scope === "fg" && !isFinishedGoods(line)) return false;
    if (filters.state !== "all" && line.state !== filters.state) return false;
    if (filters.brand !== "all" && line.brand !== filters.brand) return false;
    if (filters.channel !== "all" && line.channel !== filters.channel) return false;
    if (filters.category !== "all" && line.brandCategory !== filters.category) return false;
    if (filters.areaType !== "all" && line.areaType !== filters.areaType) return false;
    if (filters.site !== "all" && line.siteName !== filters.site) return false;
    if (q) {
      const hay =
        `${line.invoiceId} ${line.customerName} ${line.customerNo} ${line.city} ${line.state} ${line.itemName} ${line.itemId} ${line.brand} ${line.packSize}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeSalesSummary(lines: SalesLineItem[]): SalesSummary {
  const invoices = new Set<string>();
  const customers = new Set<string>();
  const skus = new Set<string>();
  const dates = new Set<string>();
  const anomalyLines: SalesLineItem[] = [];

  let totalAmount = 0;
  let taxableAmount = 0;
  let sgstAmt = 0;
  let cgstAmt = 0;
  let igstAmt = 0;
  let cessAmt = 0;
  let discountPrimary = 0;
  let discountSpecial = 0;
  let discountSecondary = 0;
  let schemeDiscount = 0;
  let totalCases = 0;
  let totalUnitCases = 0;

  for (const line of lines) {
    invoices.add(line.invoiceId);
    customers.add(line.customerNo);
    skus.add(line.itemId);
    if (line.postingDate && line.postingDate !== "Unspecified") {
      dates.add(line.postingDate);
    }
    if (line.hasLineAmountAnomaly) {
      anomalyLines.push(line);
    }
    totalAmount += line.totalAmount;
    taxableAmount += line.taxableAmount;
    sgstAmt += line.sgstAmt;
    cgstAmt += line.cgstAmt;
    igstAmt += line.igstAmt;
    cessAmt += line.cessAmt;
    discountPrimary += line.discountPrimary;
    discountSpecial += line.discountSpecial;
    discountSecondary += line.discountSecondary;
    schemeDiscount += line.schemeDiscount;
    if (line.uom.toLowerCase() === "case") {
      totalCases += line.qty;
    }
    totalUnitCases += line.unitCases;
  }

  const totalGst = sgstAmt + cgstAmt + igstAmt + cessAmt;
  const totalDiscount = discountPrimary + discountSpecial + discountSecondary + schemeDiscount;
  const grossBeforeDiscount = taxableAmount + totalDiscount;

  return {
    lineCount: lines.length,
    invoiceCount: invoices.size,
    customerCount: customers.size,
    skuCount: skus.size,
    totalAmount,
    taxableAmount,
    sgstAmt,
    cgstAmt,
    igstAmt,
    cessAmt,
    totalGst,
    discountPrimary,
    discountSpecial,
    discountSecondary,
    schemeDiscount,
    totalDiscount,
    effectiveDiscountPct: grossBeforeDiscount > 0 ? (totalDiscount / grossBeforeDiscount) * 100 : 0,
    totalCases,
    totalUnitCases,
    avgInvoiceValue: invoices.size > 0 ? totalAmount / invoices.size : 0,
    anomalyLines,
    postingDates: [...dates].sort(),
  };
}

export function groupByDimension(
  lines: SalesLineItem[],
  selector: (line: SalesLineItem) => string,
): DimensionRow[] {
  const map = new Map<
    string,
    {
      totalAmount: number;
      taxableAmount: number;
      gstAmount: number;
      discountAmount: number;
      unitCases: number;
      cases: number;
      lineCount: number;
      invoices: Set<string>;
    }
  >();

  let grandTotal = 0;

  for (const line of lines) {
    const key = selector(line) || "Unspecified";
    grandTotal += line.totalAmount;
    let entry = map.get(key);
    if (!entry) {
      entry = {
        totalAmount: 0,
        taxableAmount: 0,
        gstAmount: 0,
        discountAmount: 0,
        unitCases: 0,
        cases: 0,
        lineCount: 0,
        invoices: new Set(),
      };
      map.set(key, entry);
    }
    entry.totalAmount += line.totalAmount;
    entry.taxableAmount += line.taxableAmount;
    entry.gstAmount += line.sgstAmt + line.cgstAmt + line.igstAmt + line.cessAmt;
    entry.discountAmount +=
      line.discountPrimary + line.discountSpecial + line.discountSecondary + line.schemeDiscount;
    entry.unitCases += line.unitCases;
    if (line.uom.toLowerCase() === "case") {
      entry.cases += line.qty;
    }
    entry.lineCount += 1;
    entry.invoices.add(line.invoiceId);
  }

  return [...map.entries()]
    .map(([name, entry]) => ({
      name,
      totalAmount: entry.totalAmount,
      taxableAmount: entry.taxableAmount,
      gstAmount: entry.gstAmount,
      discountAmount: entry.discountAmount,
      unitCases: entry.unitCases,
      cases: entry.cases,
      lineCount: entry.lineCount,
      invoiceCount: entry.invoices.size,
      sharePct: grandTotal > 0 ? (entry.totalAmount / grandTotal) * 100 : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);
}

export function buildPackMatrix(lines: SalesLineItem[], limit = 8): PackMatrixRow[] {
  const map = new Map<string, PackMatrixRow>();

  for (const line of lines) {
    if (!isFinishedGoods(line)) continue;
    const size = line.packSize === "N/A" ? "Other" : line.packSize;
    let row = map.get(size);
    if (!row) {
      row = { packSize: size, CAN: 0, PET: 0, ASSP: 0, BIB: 0, OTHER: 0, total: 0 };
      map.set(size, row);
    }
    const pt = line.packType.toUpperCase();
    if (pt === "CAN") row.CAN += line.totalAmount;
    else if (pt === "PET") row.PET += line.totalAmount;
    else if (pt === "ASSP") row.ASSP += line.totalAmount;
    else if (pt === "BIB") row.BIB += line.totalAmount;
    else row.OTHER += line.totalAmount;
    row.total += line.totalAmount;
  }

  return [...map.values()].sort((a, b) => b.total - a.total).slice(0, limit);
}

export function buildCustomerSummaries(lines: SalesLineItem[]): CustomerSummary[] {
  const map = new Map<
    string,
    {
      customerNo: string;
      customerName: string;
      city: string;
      state: string;
      channel: string;
      cciGroup: string;
      invoices: Set<string>;
      skus: Set<string>;
      unitCases: number;
      cases: number;
      taxableAmount: number;
      gstAmount: number;
      discountAmount: number;
      totalAmount: number;
    }
  >();

  let grandTotal = 0;

  for (const line of lines) {
    grandTotal += line.totalAmount;
    let entry = map.get(line.customerNo);
    if (!entry) {
      entry = {
        customerNo: line.customerNo,
        customerName: line.customerName,
        city: line.city,
        state: line.state,
        channel: line.channel,
        cciGroup: line.cciGroup,
        invoices: new Set(),
        skus: new Set(),
        unitCases: 0,
        cases: 0,
        taxableAmount: 0,
        gstAmount: 0,
        discountAmount: 0,
        totalAmount: 0,
      };
      map.set(line.customerNo, entry);
    }
    entry.invoices.add(line.invoiceId);
    entry.skus.add(line.itemId);
    entry.unitCases += line.unitCases;
    if (line.uom.toLowerCase() === "case") entry.cases += line.qty;
    entry.taxableAmount += line.taxableAmount;
    entry.gstAmount += line.sgstAmt + line.cgstAmt + line.igstAmt + line.cessAmt;
    entry.discountAmount +=
      line.discountPrimary + line.discountSpecial + line.discountSecondary + line.schemeDiscount;
    entry.totalAmount += line.totalAmount;
  }

  return [...map.values()]
    .map((e) => ({
      customerNo: e.customerNo,
      customerName: e.customerName,
      city: e.city,
      state: e.state,
      channel: e.channel,
      cciGroup: e.cciGroup,
      invoiceCount: e.invoices.size,
      skuCount: e.skus.size,
      unitCases: e.unitCases,
      cases: e.cases,
      taxableAmount: e.taxableAmount,
      gstAmount: e.gstAmount,
      discountAmount: e.discountAmount,
      totalAmount: e.totalAmount,
      sharePct: grandTotal > 0 ? (e.totalAmount / grandTotal) * 100 : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);
}

export function buildSkuSummaries(lines: SalesLineItem[]): SkuSummary[] {
  const map = new Map<
    string,
    {
      itemId: string;
      itemName: string;
      brand: string;
      category: string;
      packType: string;
      packSize: string;
      itemType: string;
      uom: string;
      qty: number;
      unitCases: number;
      taxableAmount: number;
      discountAmount: number;
      totalAmount: number;
      invoices: Set<string>;
    }
  >();

  let grandTotal = 0;

  for (const line of lines) {
    grandTotal += line.totalAmount;
    let entry = map.get(line.itemId);
    if (!entry) {
      entry = {
        itemId: line.itemId,
        itemName: line.itemName,
        brand: line.brand,
        category: line.brandCategory,
        packType: line.packType,
        packSize: line.packSize,
        itemType: line.itemType,
        uom: line.uom,
        qty: 0,
        unitCases: 0,
        taxableAmount: 0,
        discountAmount: 0,
        totalAmount: 0,
        invoices: new Set(),
      };
      map.set(line.itemId, entry);
    }
    entry.qty += line.qty;
    entry.unitCases += line.unitCases;
    entry.taxableAmount += line.taxableAmount;
    entry.discountAmount +=
      line.discountPrimary + line.discountSpecial + line.discountSecondary + line.schemeDiscount;
    entry.totalAmount += line.totalAmount;
    entry.invoices.add(line.invoiceId);
  }

  return [...map.values()]
    .map((e) => ({
      itemId: e.itemId,
      itemName: e.itemName,
      brand: e.brand,
      category: e.category,
      packType: e.packType,
      packSize: e.packSize,
      itemType: e.itemType,
      uom: e.uom,
      qty: e.qty,
      unitCases: e.unitCases,
      taxableAmount: e.taxableAmount,
      discountAmount: e.discountAmount,
      totalAmount: e.totalAmount,
      invoiceCount: e.invoices.size,
      sharePct: grandTotal > 0 ? (e.totalAmount / grandTotal) * 100 : 0,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);
}

export function buildInvoiceSummaries(lines: SalesLineItem[]): InvoiceSummary[] {
  const map = new Map<string, InvoiceSummary>();

  for (const line of lines) {
    let entry = map.get(line.invoiceId);
    if (!entry) {
      entry = {
        invoiceId: line.invoiceId,
        postingDate: line.postingDate,
        customerName: line.customerName,
        city: line.city,
        state: line.state,
        siteName: line.siteName,
        channel: line.channel,
        lineCount: 0,
        unitCases: 0,
        taxableAmount: 0,
        gstAmount: 0,
        discountAmount: 0,
        totalAmount: 0,
        hasAnomaly: false,
      };
      map.set(line.invoiceId, entry);
    }
    entry.lineCount += 1;
    entry.unitCases += line.unitCases;
    entry.taxableAmount += line.taxableAmount;
    entry.gstAmount += line.sgstAmt + line.cgstAmt + line.igstAmt + line.cessAmt;
    entry.discountAmount +=
      line.discountPrimary + line.discountSpecial + line.discountSecondary + line.schemeDiscount;
    entry.totalAmount += line.totalAmount;
    if (line.hasLineAmountAnomaly) entry.hasAnomaly = true;
  }

  return [...map.values()].sort((a, b) => b.totalAmount - a.totalAmount);
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 0,
});

const decimalFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatInr(amount: number, decimals = 2): string {
  return decimals === 0 ? inrWholeFormatter.format(amount) : inrFormatter.format(amount);
}

export function formatInrCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1e7) {
    return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  }
  if (abs >= 1e5) {
    return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  }
  if (abs >= 1e3) {
    return `${sign}₹${(abs / 1e3).toFixed(1)} K`;
  }
  return `${sign}${inrWholeFormatter.format(abs)}`;
}

export function formatNumber(value: number): string {
  return numberFormatter.format(Math.round(value));
}

export function formatCases(value: number): string {
  return value >= 1000 ? numberFormatter.format(Math.round(value)) : decimalFormatter.format(value);
}

export function formatPostingDate(raw: string): string {
  const parts = raw.split("/");
  if (parts.length !== 3) return raw;
  const month = Number.parseInt(parts[0] ?? "", 10);
  const day = Number.parseInt(parts[1] ?? "", 10);
  const year = Number.parseInt(parts[2] ?? "", 10);
  if (!Number.isFinite(month) || !Number.isFinite(day) || !Number.isFinite(year)) return raw;
  const dt = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(dt);
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function salesLinesToCsv(lines: SalesLineItem[]): string {
  const headers = [
    "Invoice ID",
    "Posting Date",
    "Customer No",
    "Customer Name",
    "City",
    "State",
    "Channel",
    "CCI Group",
    "Area Type",
    "Site",
    "Item ID",
    "Item Name",
    "Item Type",
    "Brand",
    "Category",
    "Segment",
    "Pack Type",
    "Pack Size",
    "UOM",
    "Quantity",
    "Unit Cases",
    "Taxable Amount (INR)",
    "SGST (INR)",
    "CGST (INR)",
    "IGST (INR)",
    "Primary Discount (INR)",
    "Special Discount (INR)",
    "Total Amount (INR)",
  ];

  const rows = lines.map((l) =>
    [
      l.invoiceId,
      l.postingDate,
      l.customerNo,
      l.customerName,
      l.city,
      l.state,
      l.channel,
      l.cciGroup,
      l.areaType,
      l.siteName,
      l.itemId,
      l.itemName,
      l.itemType,
      l.brand,
      l.brandCategory,
      l.productSegment,
      l.packType,
      l.packSize,
      l.uom,
      l.qty,
      l.unitCases,
      l.taxableAmount.toFixed(2),
      l.sgstAmt.toFixed(2),
      l.cgstAmt.toFixed(2),
      l.igstAmt.toFixed(2),
      l.discountPrimary.toFixed(2),
      l.discountSpecial.toFixed(2),
      l.totalAmount.toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  return [headers.join(","), ...rows].join("\n");
}
