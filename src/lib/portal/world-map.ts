import "server-only";
import { geoMercator, geoNaturalEarth1, geoPath, type GeoProjection } from "d3-geo";
import type { Feature, FeatureCollection, Geometry, Polygon } from "geojson";
import { feature, merge } from "topojson-client";
import type { GeometryCollection, MultiPolygon, Polygon as TopoPolygon, Topology } from "topojson-specification";
import worldCoarse from "world-atlas/countries-110m.json";
import worldDetailed from "world-atlas/countries-50m.json";

// World map drawn on the server from Natural Earth data (public domain, via world-atlas),
// so the page needs no map service, tiles or third-party scripts. The Gulf gets an inset
// at a larger scale, because Bahrain and Qatar are a few pixels wide on a world map.

export const MAP_WIDTH = 1000;
const ANTARCTICA = "010";

// Markets missing from the coarse map that are not in the inset; [longitude, latitude]
const MARKER_POSITIONS: Record<string, [number, number]> = {
  "702": [103.82, 1.35], // Singapore
  "344": [114.17, 22.32], // Hong Kong
};

const GULF_BOUNDS: [[number, number], [number, number]] = [
  [49.4, 23.0],
  [56.6, 27.2],
];
const INSET = { x: 10, width: 220, height: 130, margin: 10 };

type CountryProps = { name: string };
type CountryTopology = Topology<{ countries: GeometryCollection<CountryProps> }>;
type CountryGeometry = TopoPolygon<CountryProps> | MultiPolygon<CountryProps>;
// Country objects in world-atlas are all polygons or multipolygons
const polygons = (geometries: unknown[]) => geometries as CountryGeometry[];
const coarse = worldCoarse as unknown as CountryTopology;
const detailed = worldDetailed as unknown as CountryTopology;

export type MapShape = { id: string; path: string };
export type MapMarker = { id: string; x: number; y: number };
export type WorldMapShape = {
  width: number;
  height: number;
  /** Country outlines in drawing order; countries with listings are picked out by id. */
  countries: MapShape[];
  markers: MapMarker[];
  inset: { x: number; y: number; width: number; height: number; land: string; countries: MapShape[] };
  /** Outline on the world map of the area the inset enlarges. */
  insetSource: { x: number; y: number; width: number; height: number };
};

const shapeCache = new Map<string, WorldMapShape>();

/**
 * Projects the map once per server process. Countries without listings are merged into
 * one land outline; `highlight` lists the ISO numeric codes that keep their own shapes.
 */
export function getWorldMapShape(highlight: string[]): WorldMapShape {
  const key = [...highlight].sort().join(",");
  const cached = shapeCache.get(key);
  if (cached) return cached;

  const geometries = coarse.objects.countries.geometries.filter((g) => g.id !== ANTARCTICA);
  const all = feature(coarse, { type: "GeometryCollection", geometries }) as FeatureCollection<Geometry, CountryProps>;
  const projection = geoNaturalEarth1().fitWidth(MAP_WIDTH, all);
  const path = geoPath(projection).digits(1);
  const [[, top], [, bottom]] = path.bounds(all);
  projection.translate([projection.translate()[0], projection.translate()[1] - top]);
  const height = Math.ceil(bottom - top);

  const wanted = new Set(highlight);
  const background = geometries.filter((g) => !wanted.has(String(g.id)));
  const countries: MapShape[] = [{ id: "land", path: path(merge(coarse, polygons(background))) ?? "" }];
  // Alphabetical, which is also the keyboard order through the map
  const listed = all.features.filter((f) => wanted.has(String(f.id)));
  for (const f of listed.sort((a, b) => a.properties.name.localeCompare(b.properties.name))) {
    countries.push({ id: String(f.id), path: path(f) ?? "" });
  }

  const markers: MapMarker[] = [];
  for (const [id, lonLat] of Object.entries(MARKER_POSITIONS)) {
    const point = wanted.has(id) ? projection(lonLat) : null;
    if (point) markers.push({ id, x: round(point[0]), y: round(point[1]) });
  }

  const [[west, south], [east, north]] = GULF_BOUNDS;
  const [x0, y0] = projection([west, north])!;
  const [x1, y1] = projection([east, south])!;
  const insetSource = { x: round(x0), y: round(y0), width: round(x1 - x0), height: round(y1 - y0) };

  const shape = { width: MAP_WIDTH, height, countries, markers, inset: buildGulfInset(height, wanted), insetSource };
  shapeCache.set(key, shape);
  return shape;
}

function buildGulfInset(mapHeight: number, wanted: Set<string>) {
  const box = { x: INSET.x, y: mapHeight - INSET.height - INSET.margin, width: INSET.width, height: INSET.height };
  const [[west, south], [east, north]] = GULF_BOUNDS;
  const area: Feature<Polygon> = {
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [[[west, south], [west, north], [east, north], [east, south], [west, south]]] },
  };
  const projection: GeoProjection = geoMercator()
    .fitExtent([[box.x, box.y], [box.x + box.width, box.y + box.height]], area)
    .clipExtent([[box.x, box.y], [box.x + box.width, box.y + box.height]]);
  const path = geoPath(projection).digits(1);

  const nearby = detailed.objects.countries.geometries.filter((g) => {
    const [[x0, y0], [x1, y1]] = geoPath(projection).bounds(feature(detailed, g) as Feature);
    return x1 > x0 && y1 > y0;
  });
  const background = nearby.filter((g) => !wanted.has(String(g.id)));
  const countries = nearby
    .filter((g) => wanted.has(String(g.id)))
    .map((g) => ({ id: String(g.id), path: path(feature(detailed, g) as Feature) ?? "" }));
  return { ...box, land: path(merge(detailed, polygons(background))) ?? "", countries };
}

const round = (n: number) => Math.round(n * 10) / 10;
