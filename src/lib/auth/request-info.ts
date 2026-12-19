import { isIP } from "node:net";

export type RequestInfo = { ipAddress: string | null; userAgent: string | null };

// On Vercel, x-forwarded-for is set by the edge network, so its first entry is the
// client. Invalid values are dropped.
export function getRequestInfo(headers: Headers): RequestInfo {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? headers.get("x-real-ip")?.trim() ?? "";
  const ipAddress = isIP(forwarded) ? forwarded : null;
  const userAgent = headers.get("user-agent")?.slice(0, 512) ?? null;
  return { ipAddress, userAgent };
}
