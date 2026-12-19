"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { recordAuditEvent } from "@/lib/auth/audit";
import { getRequestInfo } from "@/lib/auth/request-info";
import { getSession, safeRedirectPath } from "@/lib/auth/session";
import { signInWithPassword } from "@/lib/auth/sign-in";

export type SignInState = { message?: string; email?: string };

export async function signInAction(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const email = formData.get("email");
  const result = await signInWithPassword({ email, password: formData.get("password") }, await headers());
  if (!result.ok) return { message: result.message, email: typeof email === "string" ? email : "" };
  redirect(safeRedirectPath(formData.get("next")));
}

export async function signOutAction() {
  const requestHeaders = await headers();
  const session = await getSession();
  if (session) {
    await auth.api.signOut({ headers: requestHeaders });
    await recordAuditEvent({ eventType: "signed_out", userId: session.user.id, request: getRequestInfo(requestHeaders) });
  }
  redirect("/sign-in");
}
