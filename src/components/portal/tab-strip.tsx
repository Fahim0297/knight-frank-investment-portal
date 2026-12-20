"use client";

import { useEffect, useRef } from "react";

/** Horizontally scrolling row of tabs that keeps the current one visible on small screens. */
export function TabStrip({ label, currentKey, children }: { label: string; currentKey: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const current = ref.current?.querySelector<HTMLElement>("[aria-current=page]");
    const strip = ref.current;
    if (!current || !strip || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({ left: current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2 });
  }, [currentKey]);
  return (
    <nav ref={ref} aria-label={label} className="relative -mb-px flex gap-6 overflow-x-auto [scrollbar-width:none]">
      {children}
    </nav>
  );
}
