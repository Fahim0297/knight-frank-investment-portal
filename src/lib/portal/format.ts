// Display formats for listing figures.
import { TENURE_LABELS, type Tenure } from "./listing-filters";

const whole = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

export const SQ_M_PER_SQ_FT = 0.09290304;

/** Square feet in the UK and USA (and across mixed regions), square metres elsewhere, as those markets quote them. */
export const usesSquareFeet = (regionId: string | null) => regionId === null || regionId === "uk" || regionId === "usa";

export function formatSize(sqFt: number | null, sqM: number | null, regionId: string): string | null {
  if (sqFt == null) return null;
  return usesSquareFeet(regionId) ? formatSqFt(sqFt) : `${whole.format(sqM ?? sqFt * SQ_M_PER_SQ_FT)} sq m`;
}

/** A size stored in square feet, shown in the unit for a region. */
export const formatSizeIn = (sqFt: number, regionId: string | null) =>
  usesSquareFeet(regionId) ? formatSqFt(sqFt) : `${whole.format(Math.round(sqFt * SQ_M_PER_SQ_FT))} sq m`;

export const formatYield = (pct: number | null) => (pct == null ? null : `${pct.toFixed(2)}%`);

export const formatSqFt = (sqFt: number) => `${whole.format(sqFt)} sq ft`;

export const tenureLabel = (tenure: string | null) => (tenure ? (TENURE_LABELS[tenure as Tenure] ?? tenure) : null);

export const priceLabel = (basis: string) =>
  basis === "guide" ? "Guide price" : basis === "on_application" ? "Price" : "Asking price";

export const incomeLabel = (basis: string | null) =>
  basis === "net_operating_income" ? "Net operating income" : basis === "estimated_rental_value" ? "Estimated rental value" : "Net income";

const OCCUPANCY_LABELS: Record<string, string> = {
  vacant: "Vacant",
  single_let: "Single let",
  multi_let: "Multi-let",
  part_let: "Part let",
  owner_operated: "Owner operated",
};
export const occupancyLabel = (occupancy: string | null) => (occupancy ? (OCCUPANCY_LABELS[occupancy] ?? null) : null);
