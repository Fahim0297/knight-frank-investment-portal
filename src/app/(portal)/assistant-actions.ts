"use server";

import { z } from "zod";
import { type AssistantReply, answerQuestion } from "@/lib/assistant/answer";
import { requireUser } from "@/lib/auth/session";
import { toDisplayCurrency } from "@/lib/portal/money";
import { getCurrencyTable } from "@/lib/portal/queries";

const portalAddress = z
  .string()
  .max(2000)
  .regex(/^\/opportunities(\/[a-z0-9-]{1,120})?(\?|$)/)
  .nullable();

const question = z.object({
  message: z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1).max(500)),
  stateHref: portalAddress,
  contextHref: portalAddress,
});

export async function askAssistantAction(input: { message: string; stateHref: string | null; contextHref: string | null }): Promise<AssistantReply> {
  const { user } = await requireUser();
  const parsed = question.safeParse(input);
  if (!parsed.success) {
    return {
      text: "Please ask a question of up to 500 characters.",
      chips: [],
      results: [],
      comparison: false,
      total: 0,
      viewAllHref: null,
      stateHref: input.stateHref ?? null,
      alternative: null,
      suggestions: [],
      engine: "rules",
    };
  }
  return answerQuestion({
    ...parsed.data,
    userId: user.id,
    currency: toDisplayCurrency(user.preferredCurrency),
    table: await getCurrencyTable(),
  });
}
