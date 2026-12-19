import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-kf-stone px-6 text-center">
      <Logo height={36} />
      <h1 className="font-serif text-4xl">Page not found</h1>
      <p className="text-kf-muted">The page you were looking for does not exist or has moved.</p>
      <Link href="/" className={buttonClasses("dark")}>
        Back to the portal
      </Link>
    </main>
  );
}
