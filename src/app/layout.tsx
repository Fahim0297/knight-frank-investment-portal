import type { Metadata } from "next";
import { headers } from "next/headers";
import { sans, serif } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Knight Frank Investment Portal", template: "%s · Knight Frank Investment Portal" },
  description: "Private investment portal for Knight Frank clients.",
  // Private client portal: keep every page out of search engines.
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Reading request headers renders every page per request, which lets
  // Next.js attach the CSP nonce from src/proxy.ts to its scripts.
  await headers();
  return (
    <html lang="en-GB" className={`${sans.variable} ${serif.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
