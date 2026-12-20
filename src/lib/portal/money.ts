// Display currencies offered to investors; "LOCAL" shows each listing in its own currency.
export const DISPLAY_CURRENCIES = ["GBP", "USD", "EUR", "AED", "SAR", "LOCAL"] as const;
export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

export const DISPLAY_CURRENCY_LABELS: Record<DisplayCurrency, string> = {
  GBP: "Pound sterling",
  USD: "US dollar",
  EUR: "Euro",
  AED: "UAE dirham",
  SAR: "Saudi riyal",
  LOCAL: "Each listing's own currency",
};

/** Short label for buttons: the code, or "Local". */
export const displayCurrencyShort = (c: DisplayCurrency) => (c === "LOCAL" ? "Local" : c);

export type CurrencyInfo = { code: string; symbol: string; unitsPerGbp: number };
export type CurrencyTable = Record<string, CurrencyInfo>;

export const toDisplayCurrency = (stored: string | null | undefined): DisplayCurrency =>
  stored == null ? "LOCAL" : ((DISPLAY_CURRENCIES as readonly string[]).includes(stored) ? (stored as DisplayCurrency) : "GBP");

/** Converts through GBP using one indicative rate per currency. */
export function convert(amount: number, from: string, to: string, table: CurrencyTable): number {
  if (from === to) return amount;
  const source = table[from];
  const target = table[to];
  if (!source || !target) throw new Error(`Unknown currency ${!source ? from : to}`);
  return (amount / source.unitsPerGbp) * target.unitsPerGbp;
}

/** The currency an amount should be shown in for this investor. */
export const displayCurrencyFor = (listingCurrency: string, preference: DisplayCurrency) =>
  preference === "LOCAL" ? listingCurrency : preference;

const trim = (n: number, digits: number) => n.toFixed(digits).replace(/\.0+$|(\.\d*?)0+$/, "$1");

/** Compact amounts in the style of UK property marketing: £115m, AED 1.25bn, ¥38bn, £850k. */
export function formatMoney(amount: number, currency: string, table: CurrencyTable): string {
  const symbol = table[currency]?.symbol ?? currency;
  const prefix = /^[A-Z]{2,}$/.test(symbol) ? `${symbol} ` : symbol;
  const abs = Math.abs(amount);
  const [value, unit] =
    abs >= 1e9 ? [amount / 1e9, "bn"] : abs >= 1e6 ? [amount / 1e6, "m"] : abs >= 1e3 ? [amount / 1e3, "k"] : [amount, ""];
  const digits = Math.abs(value) >= 100 ? 0 : Math.abs(value) >= 10 ? 1 : 2;
  return `${prefix}${trim(value, unit ? digits : 0)}${unit}`;
}

/** Converts and formats in one step, or returns null when there is no amount. */
export function showMoney(
  amount: number | null | undefined,
  listingCurrency: string,
  preference: DisplayCurrency,
  table: CurrencyTable,
): string | null {
  if (amount == null) return null;
  const target = displayCurrencyFor(listingCurrency, preference);
  return formatMoney(convert(amount, listingCurrency, target, table), target, table);
}
