import Link from "next/link";
import { signOutAction } from "@/app/(auth)/actions";
import { Logo } from "@/components/logo";

/** Charcoal bar across the top of every signed-in page, like knightfrank.ae's utility bar. */
export function TopBar({ user }: { user: { name: string; email: string; role: string } }) {
  return (
    <header className="bg-kf-charcoal text-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <div className="flex items-center gap-10">
          <Link href="/" aria-label="Knight Frank Investment Portal home">
            <Logo tone="white" height={32} />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-8 text-[15px] md:flex">
            <Link href="/" className="hover:text-white/70">
              Opportunities
            </Link>
          </nav>
        </div>
        <details className="group relative">
          <summary className="flex cursor-pointer list-none items-center gap-3 py-2 text-sm [&::-webkit-details-marker]:hidden">
            <span className="flex h-8 w-8 items-center justify-center bg-white/10 font-medium" aria-hidden>
              {user.name.charAt(0).toUpperCase()}
            </span>
            <span className="hidden sm:inline">{user.name}</span>
            {user.role === "admin" && <span className="bg-kf-red px-2 py-0.5 text-[11px] tracking-wider uppercase">Admin</span>}
            <svg aria-hidden viewBox="0 0 12 12" className="h-3 w-3 transition-transform group-open:rotate-180">
              <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </summary>
          <div className="absolute right-0 z-50 mt-2 w-64 border border-kf-line bg-white text-kf-charcoal shadow-lg">
            <div className="border-b border-kf-line px-4 py-3">
              <p className="text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-kf-muted">{user.email}</p>
            </div>
            <Link href="/account" className="block px-4 py-3 text-sm hover:bg-kf-stone">
              Account and security
            </Link>
            <form action={signOutAction}>
              <button type="submit" className="w-full px-4 py-3 text-left text-sm hover:bg-kf-stone">
                Sign out
              </button>
            </form>
          </div>
        </details>
      </div>
    </header>
  );
}
