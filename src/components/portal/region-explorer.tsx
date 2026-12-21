"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Arrow } from "./arrow";
import { Globe, type GlobeRegion } from "./globe";
import { SourceTag } from "./source-tag";

export type RegionCard = GlobeRegion & {
  href: string;
  countries: number;
  description: string;
  cities: string[];
  priceRange: string | null;
  sample: boolean;
};

/**
 * Globe beside the region cards. Pointing at or focusing a card turns the globe to that
 * region and opens the card's description; touch screens show every description.
 */
export function RegionExplorer({ regions }: { regions: RegionCard[] }) {
  const [active, setActive] = useState<string | null>(null);
  const clearTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const activate = (id: string) => {
    clearTimeout(clearTimer.current);
    setActive(id);
  };
  // A short delay stops the globe drifting off between two neighbouring cards
  const deactivate = () => {
    clearTimeout(clearTimer.current);
    clearTimer.current = setTimeout(() => setActive(null), 150);
  };
  useEffect(() => () => clearTimeout(clearTimer.current), []);

  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:items-start lg:gap-14">
      <div className="mx-auto w-full max-w-[400px] lg:sticky lg:top-24 lg:max-w-none">
        <Globe regions={regions} active={active} />
      </div>

      <ul className="space-y-2">
        {regions.map((region) => {
          const open = region.id === active;
          return (
            <li key={region.id}>
              <Link
                href={region.href}
                onPointerEnter={() => activate(region.id)}
                onPointerLeave={deactivate}
                onFocus={() => activate(region.id)}
                onBlur={deactivate}
                className={`group block border bg-white px-6 py-4 transition-colors ${
                  open ? "border-kf-charcoal" : "border-kf-line"
                }`}
              >
                <div className="flex items-center gap-4">
                  <div className="flex flex-1 flex-wrap items-baseline justify-between gap-x-6 gap-y-0.5">
                    <h3 className="font-serif text-2xl">{region.name}</h3>
                    <p className="text-sm text-kf-muted">
                      {region.listings} {region.listings === 1 ? "opportunity" : "opportunities"} · {region.countries}{" "}
                      {region.countries === 1 ? "country" : "countries"}
                    </p>
                  </div>
                  <Arrow className={`transition-colors ${open ? "text-kf-red" : "text-kf-muted"}`} />
                </div>

                <div
                  className={`grid transition-[grid-template-rows] duration-500 ease-out motion-reduce:transition-none [@media(hover:none)]:grid-rows-[1fr] ${
                    open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <div
                      className={`pt-4 transition-opacity duration-500 motion-reduce:transition-none [@media(hover:none)]:opacity-100 ${
                        open ? "opacity-100" : "opacity-0"
                      }`}
                    >
                      <p className="text-sm leading-relaxed">{region.description}</p>
                      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                        {region.priceRange && (
                          <span>
                            <span className="text-kf-muted">Asking prices </span>
                            {region.priceRange}
                          </span>
                        )}
                        <span className="text-kf-muted">{region.cities.slice(0, 4).join(" · ")}</span>
                        <SourceTag sample={region.sample} />
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
