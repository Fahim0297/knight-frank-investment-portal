"use client";

import { askAssistant } from "./events";

function SparkIcon({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 ${className}`} fill="currentColor">
      <path d="M10 1.5l1.9 5.1 5.1 1.9-5.1 1.9L10 15.5l-1.9-5.1L3 8.5l5.1-1.9L10 1.5zM16 13l.8 2.2L19 16l-2.2.8L16 19l-.8-2.2L13 16l2.2-.8L16 13z" />
    </svg>
  );
}

/** Slim line above listing results: follow-ups that refine the list on screen. */
export function RefineWithAssistant({ prompts }: { prompts: string[] }) {
  if (prompts.length === 0) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border border-kf-line bg-white px-4 py-2.5 text-sm">
      <span className="flex items-center gap-2">
        <SparkIcon className="text-kf-red" />
        Not quite right? Ask our AI Assistant to refine these results:
      </span>
      {prompts.map((p) => (
        <button
          key={p}
          type="button"
          onClick={() => askAssistant(p, "page")}
          className="border border-kf-line bg-kf-stone/60 px-2.5 py-1 text-xs transition-colors hover:border-kf-charcoal"
        >
          {p}
        </button>
      ))}
    </div>
  );
}

/** For a list with no results: the assistant reruns the search and suggests the nearest alternative. */
export function ClosestMatchesButton() {
  return (
    <button
      type="button"
      onClick={() => askAssistant("Find the closest matches to this search", "page")}
      className="inline-flex items-center gap-2 bg-kf-red px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kf-red-dark"
    >
      <SparkIcon />
      Ask our AI Assistant for the closest matches
    </button>
  );
}

/** Property page: asks for listings of the same kind, place and price. */
export function AskForSimilar({ question }: { question: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border border-kf-line bg-white px-6 py-5">
      <p className="flex items-center gap-3">
        <SparkIcon className="text-kf-red" />
        <span>
          <span className="font-semibold">Not quite the right fit?</span>{" "}
          <span className="text-kf-muted">Our AI Assistant can find opportunities like this one.</span>
        </span>
      </p>
      <button
        type="button"
        onClick={() => askAssistant(question, "fresh")}
        className="inline-flex items-center gap-2 bg-kf-red px-5 py-2.5 text-sm font-semibold whitespace-nowrap text-white transition-colors hover:bg-kf-red-dark"
      >
        Ask for similar opportunities
        <span aria-hidden>→</span>
      </button>
    </div>
  );
}
