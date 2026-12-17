import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Knight Frank Investment Portal",
  description: "Prototype investment portal for Knight Frank clients.",
  // Private client portal: keep every page out of search engines.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
