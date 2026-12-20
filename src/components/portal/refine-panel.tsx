"use client";

import { useId, useState } from "react";

/** On small screens the explorer controls fold behind a "Refine" button; wider screens show them inline. */
export function RefinePanel({ summary, children }: { summary: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <>
      <div className="flex items-center justify-between gap-4 py-3 md:hidden">
        <p className="truncate text-sm font-medium">{summary}</p>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
          className="flex shrink-0 items-center gap-2 border border-kf-line px-3 py-1.5 text-sm font-medium"
        >
          <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M2 4h12M4 8h8M6 12h4" />
          </svg>
          Refine
        </button>
      </div>
      <div
        id={panelId}
        // Choosing a link closes the panel on small screens
        onClick={(event) => {
          if ((event.target as Element).closest("a")) setOpen(false);
        }}
        className={`${open ? "flex" : "hidden"} flex-col gap-2 pb-3 md:flex md:flex-row md:items-center md:gap-3 md:py-3`}
      >
        {children}
      </div>
    </>
  );
}
