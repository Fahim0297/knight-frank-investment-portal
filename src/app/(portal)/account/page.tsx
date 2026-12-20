import { and, desc, eq, gt } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { requireUser } from "@/lib/auth/session";
import { describeDevice } from "@/lib/describe-device";
import { revokeOtherSessionsAction, revokeSessionAction } from "./actions";
import { toDisplayCurrency } from "@/lib/portal/money";
import { getRatesDate } from "@/lib/portal/queries";
import { ChangePasswordForm } from "./change-password-form";
import { PreferencesForm } from "./preferences-form";

export const metadata: Metadata = { title: "Account and security" };

const dateOnly = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Asia/Dubai" });
const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" });

export default async function AccountPage() {
  const { user, session: current } = await requireUser();

  // Tokens are never selected, so they cannot reach the browser
  const active = await db
    .select({ id: sessions.id, userAgent: sessions.userAgent, ipAddress: sessions.ipAddress, createdAt: sessions.createdAt, updatedAt: sessions.updatedAt })
    .from(sessions)
    .where(and(eq(sessions.userId, user.id), gt(sessions.expiresAt, new Date())))
    .orderBy(desc(sessions.updatedAt));

  return (
    <main className="flex-1 bg-kf-stone">
      <div className="mx-auto max-w-4xl px-6 py-14">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label="Back to the portal home"
            className="-ml-2 flex h-8 w-8 items-center justify-center text-kf-muted transition-colors hover:bg-white hover:text-kf-charcoal"
          >
            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M16 10H4M9 5l-5 5 5 5" />
            </svg>
          </Link>
          <Eyebrow className="text-kf-muted">Account</Eyebrow>
        </div>
        <h1 className="mt-3 font-serif text-4xl">Account and security</h1>

        <section className="mt-10 border border-kf-line bg-white p-8">
          <h2 className="font-serif text-2xl">Your details</h2>
          <dl className="mt-6 grid gap-5 sm:grid-cols-2">
            {[
              ["Name", user.name],
              ["Email", user.email],
              ["Company", user.company ?? "Not set"],
              ["Access level", user.role === "admin" ? "Administrator" : "Investor"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs tracking-wider text-kf-muted uppercase">{label}</dt>
                <dd className="mt-1">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-sm text-kf-muted">To change your details, contact your Knight Frank relationship manager.</p>
        </section>

        <section className="mt-6 border border-kf-line bg-white p-8">
          <h2 className="font-serif text-2xl">Display currency</h2>
          <p className="mt-2 mb-6 text-sm text-kf-muted">
            Used for asking prices across the portal. You can also change it from the bar above any listing page.
          </p>
          <div className="max-w-md">
            <PreferencesForm currency={toDisplayCurrency(user.preferredCurrency)} ratesAsOf={dateOnly.format(await getRatesDate())} />
          </div>
        </section>

        <section className="mt-6 border border-kf-line bg-white p-8">
          <h2 className="font-serif text-2xl">Change password</h2>
          <p className="mt-2 mb-6 text-sm text-kf-muted">Changing your password signs you out everywhere except this device.</p>
          <div className="max-w-md">
            <ChangePasswordForm email={user.email} />
          </div>
        </section>

        <section className="mt-6 border border-kf-line bg-white p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl">Where you are signed in</h2>
              <p className="mt-2 text-sm text-kf-muted">Sessions end automatically after 7 days.</p>
            </div>
            {active.length > 1 && (
              <form action={revokeOtherSessionsAction}>
                <Button type="submit" variant="outline" size="sm">
                  Sign out all other devices
                </Button>
              </form>
            )}
          </div>
          <ul className="mt-6 divide-y divide-kf-line border-y border-kf-line">
            {active.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div>
                  <p className="font-medium">
                    {describeDevice(s.userAgent)}
                    {s.id === current.id && (
                      <span className="ml-3 bg-kf-stone px-2 py-0.5 text-[11px] font-medium tracking-wider uppercase">This device</span>
                    )}
                  </p>
                  <p className="mt-1 text-sm text-kf-muted">
                    Signed in {dateFormat.format(s.createdAt)} · Last active {dateFormat.format(s.updatedAt)}
                    {s.ipAddress ? ` · IP ${s.ipAddress}` : ""}
                  </p>
                </div>
                {s.id !== current.id && (
                  <form action={revokeSessionAction}>
                    <input type="hidden" name="sessionId" value={s.id} />
                    <Button type="submit" variant="ghost" size="sm" className="underline underline-offset-4">
                      Sign out
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
