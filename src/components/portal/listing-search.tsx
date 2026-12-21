"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { explorerHref, type ExplorerView } from "@/lib/portal/explorer-params";
import { NO_FILTERS } from "@/lib/portal/listing-filters";

/**
 * The main search box beside the page title. On a listing page it searches within the
 * current view and keeps the other filters; on an overview page it searches every asset
 * class in that region or country.
 */
export function ListingSearch({ view, placeName }: { view: ExplorerView; placeName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const current = view.filters?.q ?? "";
  const [text, setText] = useState(current);

  const go = (q: string | null) => {
    const href = view.asset
      ? explorerHref(view, { filters: { ...(view.filters ?? NO_FILTERS), q, page: 1 } })
      : explorerHref(view, { asset: "all", filters: { ...NO_FILTERS, q } });
    startTransition(() => router.push(href, { scroll: false }));
  };

  return (
    <form
      role="search"
      aria-label={`Search opportunities in ${placeName}`}
      onSubmit={(e) => {
        e.preventDefault();
        const q = text.replace(/\s+/g, " ").trim();
        if (q || current) go(q || null);
      }}
      className="relative w-full min-w-0 lg:flex-1"
    >
      <div className="flex h-13 border border-kf-line bg-white transition-colors focus-within:border-kf-charcoal">
        <label htmlFor="listing-search" className="hidden items-center pl-5 text-kf-muted sm:flex">
          <span className="sr-only">Search</span>
          <SearchIcon className="h-5 w-5" />
        </label>
        <input
          id="listing-search"
          name="q"
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={80}
          autoComplete="off"
          placeholder={`Search ${placeName}`}
          className="min-w-0 flex-1 bg-transparent px-4 text-base outline-none placeholder:text-kf-muted [&::-webkit-search-cancel-button]:hidden"
        />
        {text && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setText("");
              if (current) go(null);
            }}
            className="px-3 text-xl leading-none text-kf-muted hover:text-kf-charcoal"
          >
            ×
          </button>
        )}
        {/* Covers the box's border so the button sits flush with its edges */}
        <button
          type="submit"
          disabled={pending}
          className="-my-px -mr-px flex min-w-24 items-center justify-center bg-kf-red px-5 text-base font-semibold text-white transition-colors hover:bg-kf-red-dark disabled:opacity-70 sm:min-w-36 sm:px-8"
        >
          {pending ? "Searching…" : "Search"}
        </button>
      </div>
      <p className="mt-2 text-xs text-kf-muted lg:absolute lg:top-full lg:right-0 lg:left-0">
        Search by name, city or keyword, for example “data centre”, “Dubai” or “freehold hotel”.
      </p>
    </form>
  );
}

function SearchIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="9" cy="9" r="6" />
      <path d="M13.5 13.5L18 18" />
    </svg>
  );
}
