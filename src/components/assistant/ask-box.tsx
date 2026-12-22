"use client";

import Link from "next/link";
import { useState } from "react";
import { askAssistant } from "./events";

const SHORTCUTS = ["Logistics in Europe yielding above 6.5%", "Hotels in the Middle East below AED 500m", "Compare the top 3 UK offices by yield"];

/** Home page search line: ask the AI Assistant, or browse every opportunity. */
export function AskBox({ browseHref }: { browseHref: string }) {
  const [text, setText] = useState("");
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) askAssistant(text);
          setText("");
        }}
        className="flex flex-col gap-3 sm:flex-row"
      >
        <div className="flex h-13 min-w-0 border border-kf-line bg-white transition-colors focus-within:border-kf-charcoal sm:flex-1">
          <label htmlFor="ask-box" className="hidden items-center pl-5 text-kf-red sm:flex">
            <span className="sr-only">Ask our AI Assistant</span>
            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
              <path d="M10 1.5l1.9 5.1 5.1 1.9-5.1 1.9L10 15.5l-1.9-5.1L3 8.5l5.1-1.9L10 1.5zM16 13l.8 2.2L19 16l-2.2.8L16 19l-.8-2.2L13 16l2.2-.8L16 13z" />
            </svg>
          </label>
          <input
            id="ask-box"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            autoComplete="off"
            placeholder="Ask our AI Assistant"
            className="min-w-0 flex-1 bg-transparent px-4 text-base outline-none placeholder:text-kf-muted"
          />
          <button
            type="submit"
            className="-my-px -mr-px min-w-24 bg-kf-red px-5 text-base font-semibold text-white transition-colors hover:bg-kf-red-dark sm:min-w-32 sm:px-8"
          >
            Ask
          </button>
        </div>
        <Link
          href={browseHref}
          className="flex h-13 shrink-0 items-center justify-center gap-2.5 border border-kf-red px-6 text-base font-semibold text-kf-red transition-colors hover:bg-kf-red hover:text-white"
        >
          Browse all opportunities
          <span aria-hidden>→</span>
        </Link>
      </form>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-kf-muted">Try:</span>
        {SHORTCUTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => askAssistant(q)}
            className="border border-kf-line bg-white px-3 py-1 transition-colors hover:border-kf-charcoal"
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
