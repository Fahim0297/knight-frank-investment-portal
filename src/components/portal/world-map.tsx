import type { WorldMapShape } from "@/lib/portal/world-map";

export type MapCountryInfo = { name: string; regionId: string; regionName: string; listings: number; href: string };

/** Countries with listings are links; the Gulf inset repeats some of them at a larger scale. */
export function WorldMap({ shape, countries }: { shape: WorldMapShape; countries: Map<string, MapCountryInfo> }) {
  const linked = new Set<string>(); // first appearance is focusable, repeats are mouse-only

  const countryLink = (id: string, children: React.ReactNode, key: string) => {
    const info = countries.get(id);
    if (!info) return null;
    const repeat = linked.has(id);
    linked.add(id);
    const detail = `${info.listings} ${info.listings === 1 ? "opportunity" : "opportunities"} · ${info.regionName}`;
    return (
      <a
        key={key}
        href={info.href}
        className="map-country"
        data-region={info.regionId}
        data-tip={info.name}
        data-tip-detail={detail}
        aria-label={repeat ? undefined : `${info.name}: ${detail}`}
        aria-hidden={repeat || undefined}
        tabIndex={repeat ? -1 : undefined}
      >
        {children}
      </a>
    );
  };

  const [land, ...shapes] = shape.countries;
  const { inset } = shape;

  return (
    <svg
      viewBox={`0 0 ${shape.width} ${shape.height}`}
      className="world-map block h-auto w-full"
      role="group"
      aria-label="World map. Countries with opportunities are links."
    >
      <path d={land.path} className="map-land" />
      {shapes.map((c) => countryLink(c.id, <path d={c.path} />, `main-${c.id}`))}
      {shape.markers.map((m) =>
        countryLink(
          m.id,
          <>
            <circle cx={m.x} cy={m.y} r={10} className="map-hit" />
            <circle cx={m.x} cy={m.y} r={4.5} />
          </>,
          `marker-${m.id}`,
        ),
      )}

      <rect {...shape.insetSource} className="map-inset-source" />
      <g>
        <text x={inset.x} y={inset.y - 7} className="map-inset-label">
          The Gulf, enlarged
        </text>
        <rect x={inset.x} y={inset.y} width={inset.width} height={inset.height} className="map-inset" />
        <path d={inset.land} className="map-land" />
        {inset.countries.map((c) => countryLink(c.id, <path d={c.path} />, `inset-${c.id}`))}
        <rect x={inset.x} y={inset.y} width={inset.width} height={inset.height} className="map-inset-frame" />
      </g>
    </svg>
  );
}
