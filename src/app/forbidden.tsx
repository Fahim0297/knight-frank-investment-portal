import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonClasses } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-kf-stone px-6 text-center">
      <Logo height={36} />
      <h1 className="font-serif text-4xl">No access</h1>
      <p className="text-kf-muted">This page is only available to administrators.</p>
      <Link href="/" className={buttonClasses("dark")}>
        Back to the portal
      </Link>
    </main>
  );
}
