"use client";

import { geoDistance, geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import type { MultiPolygon } from "geojson";
import { useEffect, useMemo, useRef } from "react";
import { merge } from "topojson-client";
import type { GeometryCollection, MultiPolygon as TopoMultiPolygon, Polygon as TopoPolygon, Topology } from "topojson-specification";
import worldTopology from "world-atlas/countries-110m.json";

// Orthographic globe drawn with d3-geo from Natural Earth outlines (public domain, via
// world-atlas). It drifts slowly while idle and turns to a region when one is active.

export type GlobeRegion = {
  id: string;
  name: string;
  listings: number;
  /** ISO 3166-1 numeric codes of the region's countries with listings. */
  countryIds: string[];
};

const SIZE = 600;
const RADIUS = 284;
const IDLE_LATITUDE = 18;
const DRIFT_DEGREES_PER_SECOND = 4;
const START_VIEW: [number, number] = [42, IDLE_LATITUDE]; // [longitude, latitude] at the centre

// Where the globe turns for each region; [longitude, latitude]
const REGION_VIEWS: Record<string, [number, number]> = {
  asia: [104, 22],
  australia: [134, -26],
  europe: [6, 46],
  uk: [-3, 54],
  usa: [-97, 39],
  africa: [16, -6],
  "middle-east": [44, 25],
  "rest-of-world": [-78, 18],
};

// Markets too small to appear at this scale; [longitude, latitude]
const SMALL_MARKETS: Record<string, [number, number]> = {
  "048": [50.56, 26.07], // Bahrain
  "702": [103.82, 1.35], // Singapore
  "344": [114.17, 22.32], // Hong Kong
};

type CountryGeometry = TopoPolygon | TopoMultiPolygon;
const topology = worldTopology as unknown as Topology<{ countries: GeometryCollection }>;
const countries = (topology.objects.countries.geometries as CountryGeometry[]).filter((g) => g.id !== "010"); // no Antarctica
const countryById = new Map(countries.map((g) => [String(g.id), g]));
const LAND: MultiPolygon = merge(topology, countries);
const GRATICULE = geoGraticule10();

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Longitude difference in [-180, 180], so the globe always takes the short way round. */
const lonDelta = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

type Flight = { from: [number, number]; to: [number, number]; start: number; duration: number };

export function Globe({ regions, active }: { regions: GlobeRegion[]; active: string | null }) {
  const projection = useMemo(
    () =>
      geoOrthographic()
        .scale(RADIUS)
        .translate([SIZE / 2, SIZE / 2])
        .clipAngle(90)
        .precision(0.4)
        .rotate([-START_VIEW[0], -START_VIEW[1]]),
    [],
  );
  const shapes = useMemo(
    () =>
      regions.map((r) => ({
        id: r.id,
        shape: merge(topology, r.countryIds.flatMap((id) => countryById.get(id) ?? [])),
        markers: r.countryIds.filter((id) => !countryById.has(id) && SMALL_MARKETS[id]).map((id) => SMALL_MARKETS[id]),
      })),
    [regions],
  );

  // First frame, also drawn on the server so the globe is visible before scripts load
  const initial = useMemo(() => {
    const path = geoPath(projection).digits(1);
    return {
      land: path(LAND) ?? "",
      graticule: path(GRATICULE) ?? "",
      regions: shapes.map((s) => path(s.shape) ?? ""),
      markers: shapes.map((s) => s.markers.map((m) => ({ point: projection(m), visible: isVisible(m, START_VIEW) }))),
    };
  }, [projection, shapes]);

  const svgRef = useRef<SVGSVGElement>(null);
  const view = useRef<[number, number]>([...START_VIEW]);
  const flight = useRef<Flight | null>(null);
  const reducedMotion = useRef(false);

  const draw = () => {
    const svg = svgRef.current;
    if (!svg) return;
    projection.rotate([-view.current[0], -view.current[1]]);
    const path = geoPath(projection).digits(1);
    svg.querySelector("[data-layer=land]")?.setAttribute("d", path(LAND) ?? "");
    svg.querySelector("[data-layer=graticule]")?.setAttribute("d", path(GRATICULE) ?? "");
    shapes.forEach((s, i) => {
      svg.querySelector(`[data-shape="${i}"]`)?.setAttribute("d", path(s.shape) ?? "");
      s.markers.forEach((m, j) => {
        const el = svg.querySelector<SVGCircleElement>(`[data-marker="${i}-${j}"]`);
        const point = projection(m);
        if (!el || !point) return;
        el.setAttribute("cx", point[0].toFixed(1));
        el.setAttribute("cy", point[1].toFixed(1));
        el.style.visibility = isVisible(m, view.current) ? "visible" : "hidden";
      });
    });
  };

  // Turn towards the active region, or back to idle drifting
  useEffect(() => {
    const target = active ? REGION_VIEWS[active] : null;
    if (!target) {
      flight.current = null;
      return;
    }
    if (reducedMotion.current) {
      view.current = [...target];
      draw();
      return;
    }
    const from: [number, number] = [...view.current];
    const distance = Math.hypot(lonDelta(from[0], target[0]), target[1] - from[1]);
    flight.current = { from, to: target, start: performance.now(), duration: Math.min(1400, 500 + distance * 6) };
    // draw is stable for the life of the component; it reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Animation loop: runs only while the globe is on screen and motion is allowed
  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion.current = motionQuery.matches;
    let frame = 0;
    let last = performance.now();
    let onScreen = true;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const f = flight.current;
      if (f) {
        const t = Math.min(1, (now - f.start) / f.duration);
        const e = easeInOut(t);
        view.current = [f.from[0] + lonDelta(f.from[0], f.to[0]) * e, f.from[1] + (f.to[1] - f.from[1]) * e];
        draw();
      } else if (!reducedMotion.current) {
        const [lon, lat] = view.current;
        view.current = [lon - DRIFT_DEGREES_PER_SECOND * dt, lat + (IDLE_LATITUDE - lat) * Math.min(1, dt * 1.2)];
        draw();
      }
      frame = onScreen ? requestAnimationFrame(tick) : 0;
    };

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen && !frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    });
    if (svgRef.current) observer.observe(svgRef.current);
    const onMotionChange = () => (reducedMotion.current = motionQuery.matches);
    motionQuery.addEventListener("change", onMotionChange);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      motionQuery.removeEventListener("change", onMotionChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeRegion = regions.find((r) => r.id === active);
  const regionFill = (id: string) =>
    active === null ? "fill-[#a5a8a0]" : id === active ? "fill-kf-red" : "fill-[#d6d6cf]";

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[560px]">
      <svg ref={svgRef} viewBox={`0 0 ${SIZE} ${SIZE}`} className="block h-full w-full" aria-hidden="true">
        <defs>
          <radialGradient id="kf-globe-ocean" cx="38%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#e9e9e3" />
          </radialGradient>
          <radialGradient id="kf-globe-shade" cx="50%" cy="50%" r="50%">
            <stop offset="78%" stopColor="#212320" stopOpacity="0" />
            <stop offset="100%" stopColor="#212320" stopOpacity="0.1" />
          </radialGradient>
        </defs>
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="url(#kf-globe-ocean)" />
        <path data-layer="graticule" d={initial.graticule} suppressHydrationWarning className="fill-none stroke-[#212320]/[0.06]" />
        <path data-layer="land" d={initial.land} suppressHydrationWarning className="fill-[#d6d6cf]" />
        {shapes.map((s, i) => (
          <g key={s.id}>
            <path
              data-shape={i}
              d={initial.regions[i]}
              suppressHydrationWarning
              className={`stroke-white stroke-[0.5] transition-[fill] duration-500 ${regionFill(s.id)}`}
            />
            {s.markers.map((_, j) => {
              const m = initial.markers[i][j];
              return (
                <circle
                  key={j}
                  data-marker={`${i}-${j}`}
                  r={4}
                  cx={m.point?.[0].toFixed(1)}
                  cy={m.point?.[1].toFixed(1)}
                  style={{ visibility: m.visible ? "visible" : "hidden" }}
                  suppressHydrationWarning
                  className={`stroke-white stroke-1 transition-[fill,opacity] duration-500 ${regionFill(s.id)} ${
                    active !== null && s.id !== active ? "opacity-0" : ""
                  }`}
                />
              );
            })}
          </g>
        ))}
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="url(#kf-globe-shade)" className="stroke-kf-line" />
      </svg>

      {/* Region name, faded in once the globe has started turning */}
      {regions.map((r) => (
        <div
          key={r.id}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-[77%] flex justify-center transition-opacity motion-reduce:transition-none ${
            r.id === activeRegion?.id ? "opacity-100 delay-300 duration-700" : "opacity-0 duration-200"
          }`}
        >
          <div className="bg-white/85 px-5 py-2 text-center shadow-sm backdrop-blur-sm">
            <p className="font-serif text-2xl text-kf-charcoal md:text-3xl">{r.name}</p>
            <p className="mt-0.5 text-[11px] font-medium tracking-[0.18em] text-kf-muted uppercase">
              {r.listings} {r.listings === 1 ? "opportunity" : "opportunities"}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

const isVisible = (point: [number, number], centre: [number, number]) => geoDistance(point, centre) < Math.PI / 2 - 0.03;
