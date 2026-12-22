import { formatSize, formatYield, tenureLabel } from "@/lib/portal/format";
import { type CurrencyTable, type DisplayCurrency, showMoney } from "@/lib/portal/money";
import type { ListingSummary } from "@/lib/portal/queries";

/** A listing as the assistant shows it, already formatted in the investor's currency. */
export type ResultCard = {
  slug: string;
  name: string;
  place: string;
  asset: string;
  price: string;
  yield: string | null;
  yieldPct: number | null;
  income: string | null;
  size: string | null;
  tenure: string | null;
  wault: string | null;
  sample: boolean;
};

export function toCard(l: ListingSummary, assets: Map<string, string>, currency: DisplayCurrency, table: CurrencyTable): ResultCard {
  return {
    slug: l.slug,
    name: l.name,
    place: `${l.city}, ${l.country}`,
    asset: assets.get(l.assetClassId) ?? l.assetClass,
    price: showMoney(l.askingPrice, l.currencyCode, currency, table) ?? "On application",
    yield: formatYield(l.netInitialYieldPct),
    yieldPct: l.netInitialYieldPct,
    income: showMoney(l.annualIncome, l.currencyCode, currency, table),
    size: formatSize(l.sizeSqFt, l.sizeSqM, l.regionId),
    tenure: tenureLabel(l.tenure),
    wault: l.waultYears != null ? `${l.waultYears} yrs` : null,
    sample: l.isSampleData,
  };
}
