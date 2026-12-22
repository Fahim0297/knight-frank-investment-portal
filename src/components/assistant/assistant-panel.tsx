"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { askAssistantAction } from "@/app/(portal)/assistant-actions";
import type { AssistantReply, ResultCard } from "@/lib/assistant/answer";
import { ASK_EVENT, type AskContext, type AskDetail } from "./events";

type Message = { id: string; role: "user"; text: string } | { id: string; role: "assistant"; reply: AssistantReply };
/** askedOn: the page the last answer was given on */
type Saved = { messages: Message[]; stateHref: string | null; askedOn?: string | null };

const STORAGE_KEY = "kf-portal:assistant";
const HINT_KEY = "kf-portal:assistant-hint-shown";
const KEEP_MESSAGES = 30;
const EXAMPLES = [
  "Show me all logistics assets in Europe yielding above 6.5%.",
  "What hotels are available in the Middle East below AED 500 million?",
  "Compare the three highest-yielding office assets in the UK.",
  "Show me income-producing logistics investments in Europe between €50m and €150m, above 6%, excluding leasehold.",
];

// Short versions of questions the assistant answers well, shown one at a time in the first-visit hint
const HINTS = [
  "Logistics in Europe yielding above 6.5%",
  "Hotels in the Middle East below AED 500m",
  "Compare the top 3 UK offices by yield",
  "Freehold retail in the UK under £20m",
];
// Offered on a property page before the first question
const ABOUT_THIS_PROPERTY = ["Is it freehold?", "What's the income and WAULT?", "Anything similar?"];
const PROPERTY_PAGE = /^\/opportunities\/[a-z0-9-]+$/;
const HINT_DELAY_MS = 4000;
const HINT_ROTATE_MS = 3500;
const HINT_VISIBLE_MS = 15000;

const load = (): Saved => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Saved;
  } catch {
    // Storage unavailable or unreadable: start a new conversation
  }
  return { messages: [], stateHref: null };
};

/** Chat panel available on every portal page; the conversation lasts for the browser tab. */
export function AssistantPanel() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // The panel starts closed, so restoring the conversation here does not change the first render
  const [saved, setSaved] = useState<Saved>(() => (typeof window === "undefined" ? { messages: [], stateHref: null } : load()));
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, messages: saved.messages.slice(-KEEP_MESSAGES) }));
    } catch {
      // Not saved; the conversation still works for this page
    }
  }, [saved]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [saved.messages.length, pending]);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const send = useCallback(
    (question: string, context: AskContext = "conversation") => {
      const message = question.replace(/\s+/g, " ").trim();
      if (!message || pending) return;
      setOpen(true);
      setText("");
      const id = crypto.randomUUID();
      setSaved((s) => ({ ...s, messages: [...s.messages, { id, role: "user", text: message }] }));
      // The page in view gives a first question its context: a list of results, or a property
      const page = window.location.pathname;
      const onPortalPage = page === "/opportunities" || PROPERTY_PAGE.test(page);
      const contextHref = context !== "fresh" && onPortalPage ? page + window.location.search : null;
      startTransition(async () => {
        const last = load();
        // Having moved to another property since the last answer, "it" means the one on screen
        const movedProperty = PROPERTY_PAGE.test(page) && last.askedOn !== page;
        const stateHref = context === "conversation" && !movedProperty ? last.stateHref : null;
        let reply: AssistantReply;
        try {
          reply = await askAssistantAction({ message, stateHref, contextHref });
        } catch {
          reply = {
            text: "Sorry, something went wrong answering that. Please try again.",
            chips: [],
            results: [],
            comparison: false,
            total: 0,
            viewAllHref: null,
            stateHref,
            alternative: null,
            suggestions: [],
            engine: "rules",
          };
        }
        setSaved((s) => ({
          stateHref: reply.stateHref ?? s.stateHref,
          askedOn: page,
          messages: [...s.messages, { id: `${id}-reply`, role: "assistant", reply }],
        }));
      });
    },
    [pending],
  );

  useEffect(() => {
    const onAsk = (e: Event) => {
      const { question, context } = (e as CustomEvent<AskDetail>).detail;
      send(question, context);
    };
    window.addEventListener(ASK_EVENT, onAsk);
    return () => window.removeEventListener(ASK_EVENT, onAsk);
  }, [send]);

  // A one-time hint, a few seconds into the first visit of the session, for investors who have not used the assistant
  const [hintShown, setHintShown] = useState(false);
  const [hintIndex, setHintIndex] = useState(0);
  useEffect(() => {
    try {
      if (sessionStorage.getItem(HINT_KEY) || load().messages.length > 0) return;
    } catch {
      return;
    }
    const timer = setTimeout(() => {
      setHintShown(true);
      try {
        sessionStorage.setItem(HINT_KEY, "1");
      } catch {
        // Without storage the hint may appear again on the next full page load
      }
    }, HINT_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!hintShown) return;
    const hide = setTimeout(() => setHintShown(false), HINT_VISIBLE_MS);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rotate = still ? undefined : setInterval(() => setHintIndex((i) => (i + 1) % HINTS.length), HINT_ROTATE_MS);
    return () => {
      clearTimeout(hide);
      clearInterval(rotate);
    };
  }, [hintShown]);

  // On phones the panel covers the page, so following a link closes it
  const closeOnSmallScreens = () => {
    if (window.matchMedia("(max-width: 1023px)").matches) setOpen(false);
  };

  return (
    <>
      {!open && hintShown && (
        <div
          aria-label="Suggested question for the AI Assistant"
          role="region"
          className="fixed right-4 bottom-[84px] z-40 w-[min(20rem,calc(100vw-2rem))] border border-kf-line bg-white p-4 shadow-xl sm:right-5"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="text-[11px] font-medium tracking-[0.14em] text-kf-muted uppercase">Try asking our AI Assistant</p>
            <button
              type="button"
              aria-label="Dismiss the suggestion"
              onClick={() => setHintShown(false)}
              className="-mt-1.5 -mr-1.5 px-1.5 text-xl leading-none text-kf-muted hover:text-kf-charcoal"
            >
              ×
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setHintShown(false);
              send(HINTS[hintIndex], "fresh");
            }}
            className="mt-2 block text-left font-serif text-lg leading-snug hover:text-kf-red hover:underline hover:decoration-1 hover:underline-offset-4"
          >
            “{HINTS[hintIndex]}”
          </button>
          {/* Points at the button below */}
          <span aria-hidden className="absolute right-10 -bottom-[7px] h-3 w-3 rotate-45 border-r border-b border-kf-line bg-white" />
        </div>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => {
            setHintShown(false);
            setOpen(true);
          }}
          aria-controls={panelId}
          aria-expanded={false}
          className="fixed right-4 bottom-4 z-40 flex h-14 items-center gap-2.5 bg-kf-red pr-6 pl-5 text-[15px] font-semibold text-white shadow-xl transition-colors hover:bg-kf-red-dark sm:right-5 sm:bottom-5"
        >
          <SparkIcon />
          Ask our AI Assistant
        </button>
      )}

      {open && (
        <aside
          id={panelId}
          aria-label="AI Assistant"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          className="fixed inset-0 z-50 flex flex-col bg-white shadow-2xl lg:inset-auto lg:top-16 lg:right-0 lg:bottom-0 lg:w-[440px] lg:border-l lg:border-kf-line"
        >
          <header className="flex items-start justify-between gap-4 border-b border-kf-line px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 font-serif text-xl">
                <span className="text-kf-red">
                  <SparkIcon />
                </span>
                AI Assistant
              </h2>
              <p className="mt-0.5 text-xs text-kf-muted">Answers come straight from the portal&apos;s listings.</p>
            </div>
            <div className="flex items-center gap-1">
              {saved.messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSaved({ messages: [], stateHref: null })}
                  className="px-2 py-1 text-xs whitespace-nowrap text-kf-muted hover:text-kf-charcoal"
                >
                  New conversation
                </button>
              )}
              <button type="button" aria-label="Close the assistant" onClick={() => setOpen(false)} className="px-2 text-2xl leading-none text-kf-muted hover:text-kf-charcoal">
                ×
              </button>
            </div>
          </header>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5" aria-live="polite" aria-busy={pending}>
            {saved.messages.length === 0 && (
              <div>
                {PROPERTY_PAGE.test(pathname) && (
                  <div className="mb-6">
                    <p className="text-[11px] font-medium tracking-[0.14em] text-kf-muted uppercase">About this property</p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {ABOUT_THIS_PROPERTY.map((q) => (
                        <li key={q}>
                          <button
                            type="button"
                            onClick={() => send(q, "page")}
                            className="border border-kf-line bg-kf-stone/50 px-3 py-2 text-sm transition-colors hover:border-kf-charcoal"
                          >
                            {q}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="text-[15px] leading-relaxed">
                  Ask about the opportunities in plain English: region, country or city, asset class, price in any currency, yield, income,
                  size or tenure. Ask about a property by name, or follow up to refine the answer.
                </p>
                <p className="mt-5 text-[11px] font-medium tracking-[0.14em] text-kf-muted uppercase">Try one of these</p>
                <ul className="mt-2 space-y-2">
                  {EXAMPLES.map((q) => (
                    <li key={q}>
                      <button
                        type="button"
                        onClick={() => send(q)}
                        className="w-full border border-kf-line bg-kf-stone/50 px-4 py-3 text-left text-sm transition-colors hover:border-kf-charcoal"
                      >
                        {q}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {saved.messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <p className="max-w-[85%] bg-kf-charcoal px-4 py-2.5 text-sm text-white">{m.text}</p>
                </div>
              ) : (
                <Answer key={m.id} reply={m.reply} onAsk={send} onNavigate={closeOnSmallScreens} />
              ),
            )}

            {pending && (
              <p className="flex items-center gap-2 text-sm text-kf-muted">
                <span className="inline-flex gap-1" aria-hidden>
                  <span className="h-1.5 w-1.5 animate-pulse bg-kf-red" />
                  <span className="h-1.5 w-1.5 animate-pulse bg-kf-red [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 animate-pulse bg-kf-red [animation-delay:300ms]" />
                </span>
                Searching the listings…
              </p>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
            className="border-t border-kf-line p-4"
          >
            <div className="flex items-end border border-kf-line focus-within:border-kf-charcoal">
              <label htmlFor={`${panelId}-input`} className="sr-only">
                Your question
              </label>
              <textarea
                ref={inputRef}
                id={`${panelId}-input`}
                rows={1}
                maxLength={500}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(text);
                  }
                }}
                placeholder="Ask about the listings…"
                className="max-h-32 min-h-12 flex-1 resize-none bg-transparent px-3 py-3 text-[15px] outline-none [field-sizing:content]"
              />
              <button
                type="submit"
                disabled={pending || !text.trim()}
                className="-mr-px -mb-px h-12 bg-kf-red px-5 text-sm font-semibold text-white transition-colors hover:bg-kf-red-dark disabled:opacity-50"
              >
                Ask
              </button>
            </div>
            <p className="mt-2 text-[11px] text-kf-muted">UK figures from the Private Office tracker; other regions are fictional sample data.</p>
          </form>
        </aside>
      )}
    </>
  );
}

function Answer({ reply, onAsk, onNavigate }: { reply: AssistantReply; onAsk: (q: string) => void; onNavigate: () => void }) {
  return (
    <div className="space-y-3">
      <p className="text-[15px] leading-relaxed">{reply.text}</p>

      {reply.facts && reply.facts.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 border border-kf-line px-4 py-3 text-sm">
          {reply.facts.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-[11px] tracking-[0.06em] text-kf-muted uppercase">{f.label}</dt>
              <dd className="mt-0.5 font-medium">{f.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {reply.highlights && reply.highlights.length > 0 && (
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed marker:text-kf-red">
          {reply.highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}

      {reply.chips.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="What I searched for">
          {reply.chips.map((chip) => (
            <li key={chip} className="border border-kf-line px-2 py-0.5 text-xs text-kf-muted">
              {chip}
            </li>
          ))}
        </ul>
      )}

      {/* With no exact matches, the suggestion introduces the listings shown beneath it */}
      {reply.total === 0 && reply.alternative && <Alternative alternative={reply.alternative} onNavigate={onNavigate} />}

      {reply.comparison ? (
        <Comparison results={reply.results} onNavigate={onNavigate} />
      ) : (
        reply.results.length > 0 && (
          <ul className="space-y-2">
            {reply.results.map((r) => (
              <li key={r.slug}>
                <Link
                  href={`/opportunities/${r.slug}`}
                  onClick={onNavigate}
                  className="block border border-kf-line px-4 py-3 transition-colors hover:border-kf-charcoal"
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-serif text-[17px] leading-snug">{r.name}</span>
                    {r.sample && <span className="mt-1 shrink-0 text-[10px] tracking-[0.12em] text-kf-muted uppercase">Sample</span>}
                  </span>
                  <span className="mt-0.5 block text-xs text-kf-muted">
                    {r.place} · {r.asset}
                  </span>
                  <span className="mt-2 flex flex-wrap gap-x-4 text-sm">
                    <span className="font-semibold">{r.price}</span>
                    {r.yield && <span>{r.yield} NIY</span>}
                    {r.tenure && <span className="text-kf-muted">{r.tenure}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )
      )}

      {reply.total > 0 && reply.alternative && <Alternative alternative={reply.alternative} onNavigate={onNavigate} />}

      {reply.viewAllHref && (
        <Link
          href={reply.viewAllHref}
          onClick={onNavigate}
          className="inline-flex items-center gap-2 bg-kf-red px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-kf-red-dark"
        >
          View {reply.total === 1 ? "it" : `all ${reply.total}`} in the portal
          <span aria-hidden>→</span>
        </Link>
      )}

      {reply.suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {reply.suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onAsk(s)}
              className="border border-kf-line bg-kf-stone/60 px-2.5 py-1 text-xs transition-colors hover:border-kf-charcoal"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Alternative({ alternative, onNavigate }: { alternative: { text: string; href: string }; onNavigate: () => void }) {
  return (
    <p className="text-sm">
      {alternative.text}{" "}
      <Link href={alternative.href} onClick={onNavigate} className="font-medium text-kf-red hover:underline">
        View in the portal
      </Link>
    </p>
  );
}

const ROWS: { label: string; value: (r: ResultCard) => string | null; figure?: boolean }[] = [
  { label: "Asking price", value: (r) => r.price, figure: true },
  { label: "Net initial yield", value: (r) => r.yield, figure: true },
  { label: "Net income", value: (r) => r.income, figure: true },
  { label: "Size", value: (r) => r.size, figure: true },
  { label: "Tenure", value: (r) => r.tenure },
  { label: "WAULT", value: (r) => r.wault, figure: true },
  { label: "Location", value: (r) => r.place },
];

function Comparison({ results, onNavigate }: { results: ResultCard[]; onNavigate: () => void }) {
  const bestYield = Math.max(...results.map((r) => r.yieldPct ?? -1));
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full min-w-[360px] border-collapse text-left text-sm">
        <thead>
          <tr>
            <th scope="col" className="w-24 p-2">
              <span className="sr-only">Measure</span>
            </th>
            {results.map((r) => (
              <th key={r.slug} scope="col" className="border-b border-kf-charcoal p-2 align-bottom">
                <Link href={`/opportunities/${r.slug}`} onClick={onNavigate} className="font-serif text-[15px] leading-snug font-normal hover:underline">
                  {r.name}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.label} className="border-b border-kf-line">
              <th scope="row" className="p-2 text-[11px] font-medium tracking-[0.06em] text-kf-muted uppercase">
                {row.label}
              </th>
              {results.map((r) => (
                <td
                  key={r.slug}
                  className={`p-2 ${row.figure ? "whitespace-nowrap" : ""} ${row.label === "Net initial yield" && r.yieldPct !== null && r.yieldPct === bestYield ? "font-semibold text-kf-red" : ""}`}
                >
                  {row.value(r) ?? <span className="text-kf-muted">–</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SparkIcon() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
      <path d="M10 1.5l1.9 5.1 5.1 1.9-5.1 1.9L10 15.5l-1.9-5.1L3 8.5l5.1-1.9L10 1.5zM16 13l.8 2.2L19 16l-2.2.8L16 19l-.8-2.2L13 16l2.2-.8L16 13z" />
    </svg>
  );
}
