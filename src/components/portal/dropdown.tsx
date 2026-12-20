"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * Button that opens a panel of links or buttons. Closes after a choice, on a click
 * outside, or on Escape (returning focus to the button).
 */
export function Dropdown({
  label,
  value,
  children,
  align = "left",
  panelClassName = "",
}: {
  label: string;
  value: React.ReactNode;
  children: React.ReactNode;
  align?: "left" | "right";
  panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
        className={`flex w-full items-center justify-between gap-4 border px-3 py-1.5 text-left transition-colors md:w-auto md:min-w-44 ${
          open ? "border-kf-charcoal" : "border-kf-line hover:border-kf-muted"
        }`}
      >
        <span>
          <span className="block text-[10px] font-medium tracking-[0.14em] text-kf-muted uppercase">{label}</span>
          <span className="block text-sm font-medium">{value}</span>
        </span>
        <svg aria-hidden viewBox="0 0 12 12" className={`h-3 w-3 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {open && (
        <div
          id={panelId}
          // A chosen link or button closes the panel
          onClick={(event) => {
            if ((event.target as Element).closest("a, button")) setOpen(false);
          }}
          className={`absolute z-50 mt-1 max-h-[min(28rem,70vh)] w-full overflow-y-auto border border-kf-line bg-white py-1 shadow-lg md:w-72 ${
            align === "right" ? "right-0" : "left-0"
          } ${panelClassName}`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
