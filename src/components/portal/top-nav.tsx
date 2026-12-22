"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Header link that marks itself as the current page. */
export function NavLink({
  href,
  label,
  alsoActiveOn = [],
  count,
}: {
  href: string;
  label: string;
  alsoActiveOn?: string[];
  count?: number;
}) {
  const pathname = usePathname();
  const matches = (prefix: string) => (prefix === "/" ? pathname === "/" : pathname.startsWith(prefix));
  const active = [href, ...alsoActiveOn].some(matches);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex h-full items-center border-b-2 pt-0.5 text-[15px] transition-colors ${
        active ? "border-kf-red text-white" : "border-transparent text-white/75 hover:text-white"
      }`}
    >
      {label}
      {count ? (
        <span className="ml-2 bg-kf-red px-1.5 py-0.5 text-[11px] leading-none font-semibold text-white">
          {count}
          <span className="sr-only"> saved</span>
        </span>
      ) : null}
    </Link>
  );
}
