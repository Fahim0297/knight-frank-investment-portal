import "server-only";
import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";

// Cached per request. Cookies are read from the live store, not the request headers:
// after an action replaces the session (e.g. password change), Next re-renders in the
// same request and only the store holds the new cookie.
export const getSession = cache(async () => {
  const requestHeaders = new Headers(await headers());
  requestHeaders.set("cookie", (await cookies()).toString());
  return auth.api.getSession({ headers: requestHeaders });
});

export async function requireUser() {
  const session = await getSession();
  if (!session || session.user.banned) redirect("/sign-in");
  return session;
}

export async function requireAdmin() {
  const session = await requireUser();
  if (session.user.role !== "admin") forbidden();
  return session;
}

export { safeRedirectPath } from "@/lib/safe-redirect";
