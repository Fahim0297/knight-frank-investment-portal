"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setDisplayCurrencyAction } from "@/app/(portal)/preferences-actions";
import { DISPLAY_CURRENCIES, DISPLAY_CURRENCY_LABELS, type DisplayCurrency, displayCurrencyShort } from "@/lib/portal/money";
import { Dropdown } from "./dropdown";
import { DropdownItemContent, dropdownItemClasses } from "./dropdown-items";

/** Saves the investor's display currency to their account and redraws the page. */
export function CurrencyMenu({ current }: { current: DisplayCurrency }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const choose = (currency: DisplayCurrency) =>
    startTransition(async () => {
      const { ok } = await setDisplayCurrencyAction(currency);
      if (ok) router.refresh();
    });

  return (
    <Dropdown label="Prices in" value={pending ? "Updating…" : displayCurrencyShort(current)} align="right">
      {DISPLAY_CURRENCIES.map((currency) => (
        <button
          key={currency}
          type="button"
          onClick={() => choose(currency)}
          aria-pressed={currency === current}
          className={dropdownItemClasses(currency === current, false)}
        >
          <DropdownItemContent
            label={`${currency === "LOCAL" ? "Local" : currency} · ${DISPLAY_CURRENCY_LABELS[currency]}`}
            current={currency === current}
          />
        </button>
      ))}
    </Dropdown>
  );
}
