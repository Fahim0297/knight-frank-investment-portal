import { unstable_cache } from "next/cache";
import { sql } from "drizzle-orm";
import { db } from "@/db";

const REGION_ORDER = ["UK", "Middle East", "Europe", "Asia", "USA", "Australia", "Africa", "Rest of the World"];
const MAX_PER_REGION = 6;

/**
 * City names, busiest and largest markets first within each region, interleaved across
 * regions. Used on the public sign-in page, so it returns names only, no listing data.
 */
export const getRibbonCities = unstable_cache(
  async (): Promise<string[]> => {
    const rows = await db.execute<{ city: string; region: string; listings: number }>(sql`
      select city, region, count(*)::int as listings
      from property_listings
      group by city, region
      order by listings desc, coalesce(sum(asking_price_gbp), 0) desc, city`);

    const byRegion = new Map<string, string[]>();
    for (const { city, region } of rows) {
      const list = byRegion.get(region) ?? [];
      if (list.length < MAX_PER_REGION && !list.includes(city)) list.push(city);
      byRegion.set(region, list);
    }
    const queues = REGION_ORDER.map((r) => [...(byRegion.get(r) ?? [])]);
    const ordered: string[] = [];
    while (queues.some((q) => q.length)) for (const q of queues) if (q.length) ordered.push(q.shift()!);
    return [...new Set(ordered)];
  },
  ["ribbon-cities"],
  { revalidate: 3600, tags: ["listings"] },
);
