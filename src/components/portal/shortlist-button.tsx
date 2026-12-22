"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setShortlistedAction } from "@/app/(portal)/shortlist/actions";

function Heart({ filled }: { filled: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8">
      <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.7 7.9 3.8 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.4 0 5.5 3.4 4.4 6.6-1.7 4.8-9.2 9.4-9.2 9.4z" />
    </svg>
  );
}

/** Adds or removes a property from the investor's shortlist; the heart changes straight away. */
export function ShortlistButton({
  slug,
  name,
  shortlisted,
  variant = "icon",
}: {
  slug: string;
  name: string;
  shortlisted: boolean;
  variant?: "icon" | "button";
}) {
  const [saved, setSaved] = useOptimistic(shortlisted);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const toggle = () =>
    startTransition(async () => {
      setError(null);
      setSaved(!saved);
      const result = await setShortlistedAction(slug, !saved);
      if (!result.ok) setError(result.message ?? "Please try again.");
    });

  const label = saved ? `Remove ${name} from your shortlist` : `Add ${name} to your shortlist`;
  return (
    <div className={variant === "icon" ? "relative z-10" : "relative"}>
      {variant === "icon" ? (
        <button
          type="button"
          onClick={toggle}
          aria-pressed={saved}
          aria-label={label}
          title={saved ? "Remove from shortlist" : "Add to shortlist"}
          className="flex h-9 w-9 items-center justify-center bg-white/95 text-kf-red transition-colors hover:bg-white"
        >
          <Heart filled={saved} />
        </button>
      ) : (
        <button
          type="button"
          onClick={toggle}
          aria-pressed={saved}
          aria-label={label}
          className="inline-flex items-center gap-2 border border-kf-line bg-white px-4 py-2 text-sm font-semibold transition-colors hover:border-kf-charcoal"
        >
          <span className="text-kf-red">
            <Heart filled={saved} />
          </span>
          {saved ? "Shortlisted" : "Add to shortlist"}
        </button>
      )}
      {error && (
        <p role="alert" className="absolute top-full right-0 z-20 mt-1 w-56 bg-kf-charcoal px-3 py-2 text-xs text-white">
          {error}
        </p>
      )}
    </div>
  );
}
