"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth/session";
import { DISPLAY_CURRENCIES } from "@/lib/portal/money";

const currencyChoice = z.enum(DISPLAY_CURRENCIES);

async function saveDisplayCurrency(value: unknown) {
  const { user } = await requireUser();
  const parsed = currencyChoice.safeParse(value);
  if (!parsed.success) return false;
  await db
    .update(users)
    .set({ preferredCurrency: parsed.data === "LOCAL" ? null : parsed.data })
    .where(eq(users.id, user.id));
  revalidatePath("/", "layout");
  return true;
}

/** Used by the currency menu in the explorer bar. */
export async function setDisplayCurrencyAction(currency: string): Promise<{ ok: boolean }> {
  return { ok: await saveDisplayCurrency(currency) };
}

export type PreferencesState = { status?: "success" | "error"; message?: string };

/** Used by the form on the account page. */
export async function updatePreferencesAction(_previous: PreferencesState, formData: FormData): Promise<PreferencesState> {
  return (await saveDisplayCurrency(formData.get("currency")))
    ? { status: "success", message: "Display currency saved." }
    : { status: "error", message: "Choose one of the listed currencies." };
}
