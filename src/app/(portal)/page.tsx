import { Eyebrow } from "@/components/ui/eyebrow";
import { requireUser } from "@/lib/auth/session";

/** Placeholder home page. Step 3 replaces this with the region landing page. */
export default async function HomePage() {
  const { user } = await requireUser();
  const firstName = user.name.split(" ")[0];
  return (
    <main className="bg-kf-stone flex-1">
      <section className="mx-auto max-w-7xl px-6 py-20">
        <Eyebrow className="text-kf-muted">Global Investment Portal</Eyebrow>
        <h1 className="mt-4 font-serif text-5xl">Welcome, {firstName}</h1>
        <p className="mt-4 max-w-xl text-lg text-kf-muted">
          You are signed in. Region selection and the opportunity listings arrive in the next steps.
        </p>
      </section>
    </main>
  );
}
