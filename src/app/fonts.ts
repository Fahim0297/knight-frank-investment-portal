import localFont from "next/font/local";

/**
 * Free, self-hosted stand-ins for Knight Frank's licensed typefaces:
 * a serif for headlines and a clean sans-serif for everything else.
 * Served from this site, so no request goes to Google or any other host.
 */
export const sans = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});

export const serif = localFont({
  src: "../../node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-standard-normal.woff2",
  variable: "--font-source-serif",
  weight: "200 900",
  display: "swap",
});
