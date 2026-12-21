import { geoOrthographic, geoPath, geoGraticule10 } from "d3-geo";
import type { MultiPolygon } from "geojson";
import { merge } from "topojson-client";
import type { GeometryCollection, MultiPolygon as TopoMultiPolygon, Polygon as TopoPolygon, Topology } from "topojson-specification";
import worldTopology from "world-atlas/countries-110m.json";

// Small static globe centred on a property, drawn on the server in the homepage globe's style.

const SIZE = 240;
const RADIUS = 112;
type CountryGeometry = TopoPolygon | TopoMultiPolygon;
const topology = worldTopology as unknown as Topology<{ countries: GeometryCollection }>;
const countries = (topology.objects.countries.geometries as CountryGeometry[]).filter((g) => g.id !== "010");
const LAND: MultiPolygon = merge(topology, countries);
const GRATICULE = geoGraticule10();

export function LocationGlobe({
  longitude,
  latitude,
  countryNumericCode,
  label,
}: {
  longitude: number;
  latitude: number;
  countryNumericCode: string | null;
  label: string;
}) {
  // Tilted slightly so the pin sits a little above the centre
  const projection = geoOrthographic()
    .scale(RADIUS)
    .translate([SIZE / 2, SIZE / 2])
    .clipAngle(90)
    .rotate([-longitude, -latitude + 8]);
  const path = geoPath(projection).digits(1);
  const country = countries.find((g) => String(g.id) === countryNumericCode);
  const pin = projection([longitude, latitude]);

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={label} className="mx-auto block h-auto w-full max-w-[240px]">
      <defs>
        <radialGradient id="kf-mini-ocean" cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e9e9e3" />
        </radialGradient>
      </defs>
      <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="url(#kf-mini-ocean)" className="stroke-kf-line" />
      <path d={path(GRATICULE) ?? ""} className="fill-none stroke-[#212320]/[0.06]" />
      <path d={path(LAND) ?? ""} className="fill-[#d6d6cf]" />
      {country && <path d={path(merge(topology, [country])) ?? ""} className="fill-[#a5a8a0] stroke-white stroke-[0.5]" />}
      {pin && (
        <g>
          <circle cx={pin[0]} cy={pin[1]} r={11} className="fill-kf-red/15" />
          <circle cx={pin[0]} cy={pin[1]} r={4.5} className="fill-kf-red stroke-white stroke-[1.5]" />
        </g>
      )}
    </svg>
  );
}
