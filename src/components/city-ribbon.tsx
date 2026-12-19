/** Slowly scrolling list of cities; pauses on hover and stays still when reduced motion is preferred. */
export function CityRibbon({ cities }: { cities: string[] }) {
  if (!cities.length) return null;
  const items = (copy: number) =>
    cities.map((city) => (
      <li key={`${copy}-${city}`} className="flex shrink-0 items-center gap-6 pr-6" aria-hidden={copy > 0 || undefined}>
        <span className="font-serif text-2xl whitespace-nowrap text-white/85">{city}</span>
        <span aria-hidden className="h-1.5 w-1.5 rotate-45 bg-kf-red" />
      </li>
    ));

  return (
    <div className="city-ribbon relative overflow-hidden">
      {/* Two identical copies make the loop seamless; the second is hidden from screen readers */}
      <ul className="city-ribbon-track flex w-max" aria-label="Cities with opportunities">
        {items(0)}
        {items(1)}
      </ul>
    </div>
  );
}
