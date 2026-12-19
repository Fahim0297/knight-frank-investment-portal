import { isIP } from "node:net";

export type RequestInfo = { ipAddress: string | null; userAgent: string | null };

/**
 * Client IP and browser for security records. On Vercel, x-forwarded-for is
 * set by Vercel's edge network, so its first entry is the real client.
 * Anything that is not a valid IP address is discarded.
 */
export function getRequestInfo(headers: Headers): RequestInfo {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? headers.get("x-real-ip")?.trim() ?? "";
  const ipAddress = isIP(forwarded) ? forwarded : null;
  const userAgent = headers.get("user-agent")?.slice(0, 512) ?? null;
  return { ipAddress, userAgent };
}
