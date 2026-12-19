import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { Eyebrow } from "@/components/ui/eyebrow";
import { getSession, safeRedirectPath } from "@/lib/auth/session";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const next = safeRedirectPath((await searchParams).next);
  if (await getSession()) redirect(next);

  return (
    <main className="grid flex-1 lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel. No property photos here: they are visible only after sign-in. */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-kf-charcoal p-12 text-white lg:flex">
        <Logo tone="white" height={44} />
        <div className="relative z-10 max-w-lg">
          <Eyebrow className="text-white/70">Private client portal</Eyebrow>
          <h1 className="mt-5 font-serif text-5xl leading-[1.1]">Global investment opportunities, in one place.</h1>
          <p className="mt-6 text-lg text-white/70">
            Browse commercial real estate across eight regions, compare opportunities side by side and ask questions in plain
            English.
          </p>
        </div>
        <dl className="relative z-10 grid grid-cols-3 gap-6 border-t border-white/15 pt-8">
          {[
            ["8", "Regions"],
            ["6", "Asset classes"],
            ["16", "Currencies"],
          ].map(([value, label]) => (
            <div key={label}>
              <dt className="sr-only">{label}</dt>
              <dd className="font-serif text-4xl">{value}</dd>
              <dd className="mt-1 text-sm text-white/60">{label}</dd>
            </div>
          ))}
        </dl>
        <BrandPattern />
      </section>

      <section className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <Logo height={40} />
          </div>
          <Eyebrow className="text-kf-muted">Welcome back</Eyebrow>
          <h2 className="mt-3 font-serif text-4xl">Sign in</h2>
          <p className="mt-3 mb-8 text-kf-muted">Access is by invitation. Use the details your Knight Frank contact sent you.</p>
          <SignInForm next={next} />
          <p className="mt-8 text-sm text-kf-muted">
            Forgotten your password? Contact your Knight Frank relationship manager to reset it.
          </p>
        </div>
        <p className="mx-auto mt-16 w-full max-w-sm text-xs text-kf-muted">
          Prototype built for a Knight Frank technical assessment. Listings outside the UK are fictional sample data.
        </p>
      </section>
    </main>
  );
}

/** Large, faint version of the Knight Frank mark's geometry, drawn in the corner. */
function BrandPattern() {
  return (
    <svg aria-hidden viewBox="0 0 200 200" className="pointer-events-none absolute -right-24 -bottom-24 h-[28rem] w-[28rem] opacity-[0.07]">
      <path d="M0 0 L100 0 L50 50 Z M100 0 L200 0 L150 50 Z M0 100 L50 50 L100 100 Z M100 100 L150 50 L200 100 Z" fill="#fff" />
      <path d="M0 100 L100 100 L50 150 Z M100 100 L200 100 L150 150 Z M0 200 L50 150 L100 200 Z M100 200 L150 150 L200 200 Z" fill="#bf2d3f" />
    </svg>
  );
}
