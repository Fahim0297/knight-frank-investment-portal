"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { explorerHref, type ExplorerView } from "@/lib/portal/explorer-params";
import { NO_FILTERS, parseListingFilters, TENURE_LABELS, type Tenure } from "@/lib/portal/listing-filters";

export type Option = { value: number; label: string };

export type FilterChoices = {
  cities: { city: string; listings: number }[];
  tenures: { tenure: Tenure; listings: number }[];
  priceOptions: Option[];
  incomeOptions: Option[];
  yieldOptions: Option[];
  sizeOptions: Option[];
  /** "sq ft" or "sq m"; size values are always stored in square feet. */
  sizeUnit: string;
  /** Currency the price and income options are shown in. */
  currencyLabel: string;
};

const VISIBLE_CITIES = 8;

/** Filters for a listing page. Lists and checkboxes apply as soon as they change; everything is written to the address. */
export function FilterPanel({ view, choices }: { view: ExplorerView; choices: FilterChoices }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [showAllCities, setShowAllCities] = useState(false);
  const panelId = useId();
  const f = view.filters ?? NO_FILTERS;

  const apply = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const params: Record<string, string[]> = {};
    for (const [key, value] of data.entries()) {
      if (typeof value === "string" && value !== "") (params[key] ??= []).push(value);
    }
    // The search box sits beside the page title, so the current search is kept here
    const filters = { ...parseListingFilters(params), q: f.q, sort: f.sort, page: 1 };
    startTransition(() => router.push(explorerHref(view, { filters }), { scroll: false }));
  };

  const cities = showAllCities ? choices.cities : choices.cities.slice(0, VISIBLE_CITIES);
  // Keep chosen cities visible even when the list is shortened
  const hidden = choices.cities.slice(VISIBLE_CITIES).filter((c) => f.cities.includes(c.city));

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between border border-kf-line bg-white px-4 py-3 text-sm font-medium lg:hidden"
      >
        Filters
        <span className="text-kf-muted">{open ? "Hide" : "Show"}</span>
      </button>

      <form
        id={panelId}
        aria-label="Filter opportunities"
        onSubmit={(e) => {
          e.preventDefault();
          apply(e.currentTarget);
        }}
        onChange={(e) => {
          const field = e.target as unknown as HTMLElement;
          if (field instanceof HTMLSelectElement || (field instanceof HTMLInputElement && field.type === "checkbox")) apply(e.currentTarget);
        }}
        className={`${open ? "block" : "hidden"} mt-3 space-y-6 border border-kf-line bg-white p-5 transition-opacity lg:mt-0 lg:block ${
          pending ? "opacity-60" : ""
        }`}
        aria-busy={pending}
      >
        {choices.cities.length > 1 && (
          <fieldset>
            <legend className="text-[11px] font-medium tracking-[0.14em] text-kf-muted uppercase">City</legend>
            <div className="mt-2 space-y-1.5">
              {[...cities, ...(showAllCities ? [] : hidden)].map((c) => (
                <Checkbox key={c.city} name="city" value={c.city} label={c.city} count={c.listings} checked={f.cities.includes(c.city)} />
              ))}
            </div>
            {choices.cities.length > VISIBLE_CITIES && (
              <button type="button" onClick={() => setShowAllCities(!showAllCities)} className="mt-2 text-sm text-kf-red hover:underline">
                {showAllCities ? "Show fewer" : `Show all ${choices.cities.length} cities`}
              </button>
            )}
          </fieldset>
        )}

        <Range
          legend={`Asking price (${choices.currencyLabel})`}
          minName="price_min"
          maxName="price_max"
          min={f.priceMin}
          max={f.priceMax}
          options={choices.priceOptions}
        />
        <Range legend="Net initial yield" minName="yield_min" maxName="yield_max" min={f.yieldMin} max={f.yieldMax} options={choices.yieldOptions} />
        <Select
          label={`Net income at least (${choices.currencyLabel})`}
          name="income_min"
          value={f.incomeMin}
          options={choices.incomeOptions}
        />
        <Range legend={`Size (${choices.sizeUnit})`} minName="size_min" maxName="size_max" min={f.sizeMin} max={f.sizeMax} options={choices.sizeOptions} />

        {choices.tenures.length > 0 && (
          <fieldset>
            <legend className="text-[11px] font-medium tracking-[0.14em] text-kf-muted uppercase">Tenure</legend>
            <div className="mt-2 space-y-1.5">
              {choices.tenures.map((t) => (
                <Checkbox
                  key={t.tenure}
                  name="tenure"
                  value={t.tenure}
                  label={TENURE_LABELS[t.tenure]}
                  count={t.listings}
                  checked={f.tenure.includes(t.tenure)}
                />
              ))}
            </div>
          </fieldset>
        )}
      </form>
    </div>
  );
}

function Checkbox({ name, value, label, count, checked }: { name: string; value: string; label: string; count: number; checked: boolean }) {
  return (
    <label className={`flex cursor-pointer items-center justify-between gap-3 text-sm ${count === 0 && !checked ? "text-kf-muted" : ""}`}>
      <span className="flex items-center gap-2.5">
        <input type="checkbox" name={name} value={value} defaultChecked={checked} key={String(checked)} className="h-4 w-4 accent-kf-red" />
        {label}
      </span>
      <span className="text-xs text-kf-muted tabular-nums">{count}</span>
    </label>
  );
}

function Select({ label, name, value, options, id }: { label: string; name: string; value: number | null; options: Option[]; id?: string }) {
  const fallbackId = useId();
  const selectId = id ?? fallbackId;
  // A value from the address that is not one of the choices (after a currency change, say)
  const all = value !== null && !options.some((o) => o.value === value) ? [...options, { value, label: "Custom" }] : options;
  return (
    <div>
      <label htmlFor={selectId} className="text-[11px] font-medium tracking-[0.14em] text-kf-muted uppercase">
        {label}
      </label>
      <div className="mt-2">
        <SelectBox id={selectId} name={name} value={value} options={all} placeholder="Any" />
      </div>
    </div>
  );
}

function Range({
  legend,
  minName,
  maxName,
  min,
  max,
  options,
}: {
  legend: string;
  minName: string;
  maxName: string;
  min: number | null;
  max: number | null;
  options: Option[];
}) {
  const withValue = (v: number | null) =>
    v !== null && !options.some((o) => o.value === v) ? [...options, { value: v, label: "Custom" }].sort((a, b) => a.value - b.value) : options;
  return (
    <fieldset>
      <legend className="text-[11px] font-medium tracking-[0.14em] text-kf-muted uppercase">{legend}</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <SelectBox name={minName} value={min} options={withValue(min)} placeholder="No min" ariaLabel={`${legend}, minimum`} />
        <SelectBox name={maxName} value={max} options={withValue(max)} placeholder="No max" ariaLabel={`${legend}, maximum`} />
      </div>
    </fieldset>
  );
}

function SelectBox({
  id,
  name,
  value,
  options,
  placeholder,
  ariaLabel,
}: {
  id?: string;
  name: string;
  value: number | null;
  options: Option[];
  placeholder: string;
  ariaLabel?: string;
}) {
  return (
    <div className="relative">
      <select
        id={id}
        name={name}
        aria-label={ariaLabel}
        defaultValue={value ?? ""}
        key={value ?? "none"}
        className="h-10 w-full appearance-none border border-kf-line bg-white pr-8 pl-3 text-sm transition-colors hover:border-kf-muted focus:border-kf-charcoal"
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg aria-hidden viewBox="0 0 12 12" className="pointer-events-none absolute top-1/2 right-3 h-3 w-3 -translate-y-1/2">
        <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </div>
  );
}
