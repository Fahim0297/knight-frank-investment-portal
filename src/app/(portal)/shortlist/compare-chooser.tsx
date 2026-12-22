"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";

/** Toggles which shortlisted properties appear in the comparison; the choice lives in the address. */
export function CompareChooser({ options, selected, limit }: { options: { slug: string; name: string }[]; selected: string[]; limit: number }) {
  const router = useRouter();
  const [chosen, setChosen] = useOptimistic(selected);
  const [, startTransition] = useTransition();

  const toggle = (slug: string) => {
    const next = chosen.includes(slug) ? chosen.filter((s) => s !== slug) : [...chosen, slug];
    startTransition(() => {
      setChosen(next);
      const query = next.length ? `?${next.map((s) => `compare=${encodeURIComponent(s)}`).join("&")}` : "?compare=";
      router.replace(`/shortlist${query}`, { scroll: false });
    });
  };

  return (
    <fieldset className="mt-4">
      <legend className="sr-only">Opportunities to compare</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = chosen.includes(o.slug);
          const full = !on && chosen.length >= limit;
          return (
            <label
              key={o.slug}
              className={`flex cursor-pointer items-center gap-2 border px-3 py-1.5 text-sm transition-colors has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 ${
                on ? "border-kf-charcoal bg-kf-charcoal text-white" : "border-kf-line bg-white hover:border-kf-charcoal"
              }`}
            >
              <input type="checkbox" checked={on} disabled={full} onChange={() => toggle(o.slug)} className="accent-kf-red" />
              {o.name}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
