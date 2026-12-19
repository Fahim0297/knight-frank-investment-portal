import type { Metadata } from "next";
import { headers } from "next/headers";
import { sans, serif } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Knight Frank Investment Portal", template: "%s · Knight Frank Investment Portal" },
  description: "Private investment portal for Knight Frank clients.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Makes every page dynamic so Next.js can attach the per-request CSP nonce to its scripts
  await headers();
  return (
    <html lang="en-GB" className={`${sans.variable} ${serif.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
