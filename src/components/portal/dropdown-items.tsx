// Item styling shared by server-rendered links and client-side buttons inside a Dropdown.

export const dropdownItemClasses = (current: boolean, muted: boolean) =>
  `flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left text-sm transition-colors hover:bg-kf-stone ${
    current ? "bg-kf-stone font-medium" : ""
  } ${muted ? "text-kf-muted" : ""}`;

/** Item content: a label, an optional count, and a tick on the current choice. */
export function DropdownItemContent({ label, count, current }: { label: string; count?: number; current: boolean }) {
  return (
    <>
      <span className="flex items-center gap-2">
        <span aria-hidden className={`w-3 text-kf-red ${current ? "" : "invisible"}`}>
          ✓
        </span>
        {label}
      </span>
      {count !== undefined && <span className="text-xs text-kf-muted tabular-nums">{count}</span>}
    </>
  );
}

export function DropdownHeading({ children }: { children: React.ReactNode }) {
  return <p className="px-4 pt-3 pb-1 text-[10px] font-medium tracking-[0.14em] text-kf-muted uppercase">{children}</p>;
}
