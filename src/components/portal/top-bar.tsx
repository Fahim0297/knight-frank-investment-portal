import Link from "next/link";
import { Logo } from "@/components/logo";
import { AccountMenu } from "./account-menu";
import { NavLink } from "./top-nav";

// Section links go on the left; Account always sits on the right, before the user menu.
const SECTION_LINKS = [{ href: "/", label: "Opportunities", alsoActiveOn: ["/opportunities"] }];

/** Pinned to the top of every signed-in page. */
export function TopBar({ user, shortlistCount }: { user: { name: string; email: string; role: string }; shortlistCount: number }) {
  return (
    <header className="sticky top-0 z-40 bg-kf-charcoal text-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
        <div className="flex h-full items-center gap-10">
          <Link href="/" aria-label="Knight Frank Investment Portal home">
            <Logo tone="white" height={32} />
          </Link>
          <nav aria-label="Main" className="hidden h-full items-stretch gap-8 md:flex">
            {SECTION_LINKS.map((link) => (
              <NavLink key={link.href} {...link} />
            ))}
            <NavLink href="/shortlist" label="Shortlist" count={shortlistCount} />
          </nav>
        </div>
        <div className="flex h-full items-center gap-8">
          <nav aria-label="Account" className="hidden h-full md:flex">
            <NavLink href="/account" label="Account" />
          </nav>
          <AccountMenu user={user} shortlistCount={shortlistCount} />
        </div>
      </div>
    </header>
  );
}
