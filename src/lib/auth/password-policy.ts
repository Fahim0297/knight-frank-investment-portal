import { z } from "zod";

/**
 * Password rules, shared by every place a password is set.
 * Length matters far more than character mix, so the rule is simply
 * 12 to 128 characters (NIST SP 800-63B). Known leaked passwords are
 * rejected separately by the breach check.
 */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(PASSWORD_MAX_LENGTH, `Use no more than ${PASSWORD_MAX_LENGTH} characters.`);

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
