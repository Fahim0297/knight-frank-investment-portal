import type { ExplorerView } from "./explorer-params";
import type { ListingCell } from "./summaries";

// Which listing cells count towards each control in the explorer.

export const inGeography = (c: ListingCell, v: Pick<ExplorerView, "regionId" | "countryCode">) =>
  (!v.regionId || c.regionId === v.regionId) && (!v.countryCode || c.countryCode === v.countryCode);

export const inAssetClass = (c: ListingCell, v: Pick<ExplorerView, "asset">) =>
  !v.asset || v.asset === "all" || c.assetClassId === v.asset;

export function countBy(cells: ListingCell[], key: (c: ListingCell) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const c of cells) counts.set(key(c), (counts.get(key(c)) ?? 0) + c.listings);
  return counts;
}

export const total = (cells: ListingCell[]) => cells.reduce((sum, c) => sum + c.listings, 0);
