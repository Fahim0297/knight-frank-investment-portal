import type { NextConfig } from "next";

/** Security headers sent with every response. The CSP is set per request in src/proxy.ts. */
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Cache Components is left off on purpose: its pre-built page shells cannot
  // carry the per-request CSP nonce, and every page here is personal to the
  // signed-in user anyway, so pages are rendered on each request.
  poweredByHeader: false,
  experimental: { authInterrupts: true }, // enables forbidden() for admin-only pages
  // Property photos are served by a protected route, not from /public.
  outputFileTracingIncludes: { "/api/property-images/[file]": ["./data/images/properties/**"] },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
