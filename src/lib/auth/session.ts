import "server-only";
import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";

/**
 * The signed-in session for this request, checked against the database.
 * Cached per request, so calling it in several places costs one lookup.
 *
 * The cookie header is rebuilt from the live cookie store: when a server
 * action replaces the session (for example after a password change), Next.js
 * re-renders the page in the same request, and only the cookie store already
 * holds the new session cookie.
 */
export const getSession = cache(async () => {
  const requestHeaders = new Headers(await headers());
  requestHeaders.set("cookie", (await cookies()).toString());
  return auth.api.getSession({ headers: requestHeaders });
});

/** Use at the top of every protected page, action and route. */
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
