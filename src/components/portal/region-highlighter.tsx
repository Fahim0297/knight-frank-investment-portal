"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Tip = { title: string; detail: string; x: number; y: number };

/**
 * Links the world map and the region cards: pointing at a country or a card highlights
 * its whole region in both, and countries show a small label. Elements opt in with
 * data-region; map countries also carry data-tip and data-tip-detail.
 */
export function RegionHighlighter({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [active, setActive] = useState<string | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.toggleAttribute("data-highlighting", active !== null);
    root.querySelectorAll<HTMLElement | SVGElement>("[data-region]").forEach((el) => {
      el.toggleAttribute("data-active", el.dataset.region === active);
    });
  }, [active]);

  const point = (clientX: number, clientY: number) => {
    const box = ref.current!.getBoundingClientRect();
    return { x: clientX - box.left, y: clientY - box.top };
  };

  const show = (target: EventTarget | null, at: { x: number; y: number } | null) => {
    const el = target instanceof Element ? target.closest<HTMLElement | SVGElement>("[data-region]") : null;
    setActive(el?.dataset.region ?? null);
    setTip(el?.dataset.tip && at ? { title: el.dataset.tip, detail: el.dataset.tipDetail ?? "", ...at } : null);
  };

  const clear = () => {
    setActive(null);
    setTip(null);
  };

  return (
    <div
      ref={ref}
      className={`relative ${className}`}
      onPointerOver={(e) => show(e.target, point(e.clientX, e.clientY))}
      onPointerMove={(e) => tip && setTip({ ...tip, ...point(e.clientX, e.clientY) })}
      onPointerLeave={clear}
      onFocus={(e) => {
        const box = e.target.getBoundingClientRect();
        show(e.target, point(box.left + box.width / 2, box.top));
      }}
      onBlur={(e) => {
        if (!ref.current?.contains(e.relatedTarget as Node | null)) clear();
      }}
      // Map links are SVG anchors; route them through the client router like other links
      onClick={(e) => {
        const link = (e.target as Element).closest("a.map-country");
        const href = link?.getAttribute("href");
        if (!href || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        router.push(href);
      }}
    >
      {children}
      {tip && (
        <div
          role="presentation"
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[calc(100%+12px)] bg-kf-charcoal px-3 py-2 text-white shadow-lg"
          style={{ left: tip.x, top: tip.y }}
        >
          <p className="text-sm font-medium whitespace-nowrap">{tip.title}</p>
          <p className="text-xs whitespace-nowrap text-white/70">{tip.detail}</p>
        </div>
      )}
    </div>
  );
}
