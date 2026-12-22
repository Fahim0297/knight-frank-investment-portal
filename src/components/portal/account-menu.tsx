"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { signOutAction } from "@/app/(auth)/actions";

type MenuUser = { name: string; email: string; role: string };

export function AccountMenu({ user, shortlistCount }: { user: MenuUser; shortlistCount: number }) {
  const pathname = usePathname();
  // Remembers the page the menu was opened on, so it closes itself on navigation
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (value: boolean) => setOpenOn(value ? pathname : null);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Close on a click outside or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpenOn(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenOn(null);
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
        aria-controls={menuId}
        onClick={() => setOpen(!open)}
        className="flex items-center gap-3 py-2 text-sm"
      >
        <span className="flex h-8 w-8 items-center justify-center bg-white/10 font-medium" aria-hidden>
          {user.name.charAt(0).toUpperCase()}
        </span>
        <span className="hidden sm:inline">{user.name}</span>
        {user.role === "admin" && <span className="bg-kf-red px-2 py-0.5 text-[11px] tracking-wider uppercase">Admin</span>}
        <svg aria-hidden viewBox="0 0 12 12" className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`}>
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>

      {open && (
        <div id={menuId} className="absolute right-0 z-50 mt-2 w-64 border border-kf-line bg-white text-kf-charcoal shadow-lg">
          <div className="border-b border-kf-line px-4 py-3">
            <p className="text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-kf-muted">{user.email}</p>
          </div>
          {/* The header hides its section links on phones */}
          <Link href="/shortlist" onClick={() => setOpen(false)} className="block px-4 py-3 text-sm hover:bg-kf-stone md:hidden">
            Your shortlist{shortlistCount ? ` (${shortlistCount})` : ""}
          </Link>
          <Link href="/account" onClick={() => setOpen(false)} className="block px-4 py-3 text-sm hover:bg-kf-stone">
            Account and security
          </Link>
          <form action={signOutAction}>
            <button type="submit" className="w-full px-4 py-3 text-left text-sm hover:bg-kf-stone">
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
