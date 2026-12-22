// Validation for the NDA and enquiry forms, shared by the server actions and tests.
import { z } from "zod";

export const NDA_TERMS_VERSION = "portal-prototype-2026-12";

export const ndaForm = z.object({
  signedName: z
    .string()
    .transform((s) => s.replace(/\s+/g, " ").trim())
    .pipe(z.string().min(2, "Type your full name to sign.").max(120, "Use 120 characters or fewer.")),
  agree: z.literal("on", { error: "Tick the box to accept the terms." }),
});

export const ENQUIRY_TOPICS = ["further_information", "arrange_call", "arrange_viewing", "pricing_and_terms"] as const;
export const ENQUIRY_TOPIC_LABELS: Record<(typeof ENQUIRY_TOPICS)[number], string> = {
  further_information: "Request further information",
  arrange_call: "Arrange a call with an advisor",
  arrange_viewing: "Arrange a viewing",
  pricing_and_terms: "Discuss pricing and terms",
};

export const enquiryForm = z
  .object({
    topic: z.enum(ENQUIRY_TOPICS, { error: "Choose what you would like to discuss." }),
    contactMethod: z.enum(["email", "phone"], { error: "Choose how we should contact you." }),
    phone: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || undefined),
    message: z
      .string()
      .trim()
      .min(1, "Add a short message.")
      .max(2000, "Keep the message under 2,000 characters."),
  })
  .superRefine((v, ctx) => {
    if (v.contactMethod === "phone" && !(v.phone && /^\+?[\d\s().-]{6,25}$/.test(v.phone))) {
      ctx.addIssue({ code: "custom", path: ["phone"], message: "Enter a phone number, including the country code." });
    }
  });

/** Enquiries one investor may send in an hour, so the form cannot be used to flood the team. */
export const ENQUIRIES_PER_HOUR = 5;
export const INTEREST_REGISTRATIONS_PER_HOUR = 20;
