"use client";

import { startTransition, useActionState } from "react";
import { updatePreferencesAction, type PreferencesState } from "@/app/(portal)/preferences-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DISPLAY_CURRENCIES, DISPLAY_CURRENCY_LABELS, type DisplayCurrency } from "@/lib/portal/money";

export function PreferencesForm({ currency, ratesAsOf }: { currency: DisplayCurrency; ratesAsOf: string }) {
  const [state, formAction, pending] = useActionState<PreferencesState, FormData>(updatePreferencesAction, {});
  return (
    <form
      // Submitted by hand rather than through the action prop, which would reset the select after saving
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="space-y-5"
    >
      {state.message && <Alert tone={state.status === "success" ? "success" : "error"}>{state.message}</Alert>}
      <div>
        <label htmlFor="currency" className="block text-sm font-medium">
          Show prices in
        </label>
        <div className="relative mt-2">
          <select
            id="currency"
            name="currency"
            defaultValue={currency}
            className="h-11 w-full appearance-none border border-kf-line bg-white px-3 pr-10 text-[15px] transition-colors hover:border-kf-muted focus:border-kf-charcoal"
          >
            {DISPLAY_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c === "LOCAL" ? "Local currency" : c} · {DISPLAY_CURRENCY_LABELS[c]}
              </option>
            ))}
          </select>
          <svg aria-hidden viewBox="0 0 12 12" className="pointer-events-none absolute top-1/2 right-3 h-3 w-3 -translate-y-1/2">
            <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </div>
        <p className="mt-2 text-sm text-kf-muted">
          Converted at indicative exchange rates from {ratesAsOf}. Figures are for comparison only.
        </p>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save preference"}
      </Button>
    </form>
  );
}
