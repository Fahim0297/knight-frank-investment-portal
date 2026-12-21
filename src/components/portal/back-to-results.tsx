"use client";

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";

// The last listing page visited in this tab, so "Back to results" keeps its search and filters
const STORAGE_KEY = "kf-portal:last-results";

const subscribeToNothing = () => () => {};

function readRemembered() {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    return value?.startsWith("/opportunities?") ? value : null;
  } catch {
    return null;
  }
}

/** Placed on listing pages: remembers their address for this browser tab. */
export function RememberResults({ href }: { href: string }) {
  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, href);
    } catch {
      // Storage can be unavailable (private modes, strict settings); the link falls back
    }
  }, [href]);
  return null;
}

/** Returns to the remembered listing page, or to a sensible list when there is none. */
export function BackToResults({ fallbackHref }: { fallbackHref: string }) {
  // Read after hydration; the server renders the fallback
  const remembered = useSyncExternalStore(subscribeToNothing, readRemembered, () => null);
  const href = remembered ?? fallbackHref;
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-sm text-kf-muted transition-colors hover:text-kf-charcoal">
      <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M16 10H4M9 5l-5 5 5 5" />
      </svg>
      Back to results
    </Link>
  );
}
