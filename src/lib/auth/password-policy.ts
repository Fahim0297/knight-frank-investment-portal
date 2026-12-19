import { z } from "zod";

// Length-based rule per NIST SP 800-63B; leaked passwords are rejected by the breach check.
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Use no more than ${PASSWORD_MAX_LENGTH} characters.`);

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
