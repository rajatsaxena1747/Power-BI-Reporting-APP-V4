import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { COCA_COLA_SALES_SEED } from "@/lib/coca-cola-sales-seed";
import {
  buildPackMatrix,
  computeSalesSummary,
  DEFAULT_SALES_FILTERS,
  filterSalesLines,
  groupByDimension,
  parseSaleRegisterCsv,
} from "@/lib/sales-register";

describe("Coca-Cola Sale Register data & aggregations", () => {
  it("matches the uploaded CSV totals to the exact paisa", () => {
    const csvPath = resolve(process.cwd(), "public/assets/aistudio/Sale_Register_5bff939f.csv");
    const parsed = parseSaleRegisterCsv(readFileSync(csvPath, "utf8"));

    expect(parsed.length).toBe(142);
    expect(COCA_COLA_SALES_SEED.length).toBe(142);

    const summary = computeSalesSummary(parsed);
    expect(summary.invoiceCount).toBe(63);
    expect(summary.customerCount).toBe(41);
    expect(summary.skuCount).toBe(53);
    expect(summary.totalAmount).toBeCloseTo(9181820.58, 2);
    expect(summary.taxableAmount).toBeCloseTo(7128781.96, 2);
    expect(summary.sgstAmt).toBeCloseTo(1011957.28, 2);
    expect(summary.cgstAmt).toBeCloseTo(1011957.28, 2);
    expect(summary.igstAmt).toBeCloseTo(29124.06, 2);
    expect(summary.totalDiscount).toBeCloseTo(644617.1, 2);
    expect(summary.anomalyLines.map((l) => l.invoiceId).sort()).toEqual([
      "BP27SALE012951",
      "BP27SALE012952",
    ]);
  });

  it("filters Finished Goods accurately and computes pack matrix", () => {
    const fgLines = filterSalesLines(COCA_COLA_SALES_SEED, {
      ...DEFAULT_SALES_FILTERS,
      scope: "fg",
    });
    const summary = computeSalesSummary(fgLines);
    expect(summary.lineCount).toBe(128);
    expect(summary.totalAmount).toBeCloseTo(8305982.24, 2);
    expect(summary.taxableAmount).toBeCloseTo(6335241.26, 2);
    expect(summary.anomalyLines.length).toBe(0);

    const brands = groupByDimension(fgLines, (l) => l.brand);
    expect(brands[0]?.name).toBe("THUMS-UP");

    const packMatrix = buildPackMatrix(fgLines);
    expect(packMatrix.length).toBeGreaterThan(0);
    expect(packMatrix[0]?.total).toBeGreaterThan(0);
  });
});
