import type { NextConfig } from "next";

// The CSP is set per request in src/proxy.ts.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Cache Components stays off: prerendered shells can't carry the per-request CSP nonce,
  // and every page is personal to the signed-in user anyway.
  poweredByHeader: false,
  experimental: { authInterrupts: true }, // enables forbidden()
  // Bundle the photos with the protected image route
  outputFileTracingIncludes: {
    "/api/property-images/[file]": ["./data/images/properties/**"],
    "/api/investment-memorandum/[slug]": ["./data/images/properties/**", "./public/brand/**"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
