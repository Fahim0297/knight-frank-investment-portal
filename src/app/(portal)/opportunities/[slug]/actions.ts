"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { recordAuditEvent } from "@/lib/auth/audit";
import { getRequestInfo } from "@/lib/auth/request-info";
import { requireUser } from "@/lib/auth/session";
import { createEnquiry, enquiryLimitReached, interestLimitReached, registerInterest, signNda } from "@/lib/portal/investor-activity";
import { enquiryForm, ndaForm } from "@/lib/portal/investor-rules";
import { getPropertyDetail } from "@/lib/portal/property-detail";

export type FormState = { status?: "success" | "error"; message?: string; fieldErrors?: Record<string, string> };

const firstErrors = (issues: { path: PropertyKey[]; message: string }[]) =>
  Object.fromEntries(issues.reverse().map((i) => [String(i.path[0]), i.message]));

export async function registerInterestAction(slug: string): Promise<FormState> {
  const { user } = await requireUser();
  const detail = await getPropertyDetail(slug);
  if (!detail) return { status: "error", message: "This opportunity is no longer available." };
  if (await interestLimitReached(user.id)) {
    return { status: "error", message: "You have registered interest in many opportunities in the last hour. Please try again later." };
  }

  if (await registerInterest(user.id, detail.id)) {
    await recordAuditEvent({
      eventType: "interest_registered",
      userId: user.id,
      request: getRequestInfo(await headers()),
      details: { property: detail.listing.referenceCode },
    });
  }
  revalidatePath(`/opportunities/${slug}`);
  return { status: "success" };
}

export async function signNdaAction(slug: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireUser();
  const detail = await getPropertyDetail(slug);
  if (!detail) return { status: "error", message: "This opportunity is no longer available." };

  const parsed = ndaForm.safeParse({ signedName: formData.get("signedName") ?? "", agree: formData.get("agree") ?? undefined });
  if (!parsed.success) return { status: "error", fieldErrors: firstErrors(parsed.error.issues) };

  const signedNow = await signNda({ userId: user.id, propertyId: detail.id, signedName: parsed.data.signedName, company: user.company ?? null });
  if (signedNow) {
    await recordAuditEvent({
      eventType: "nda_signed",
      userId: user.id,
      request: getRequestInfo(await headers()),
      details: { property: detail.listing.referenceCode },
    });
  }
  revalidatePath(`/opportunities/${slug}`);
  return { status: "success", message: "Agreement signed. The Investment Memorandum is ready to download." };
}

export async function sendEnquiryAction(slug: string, _previous: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requireUser();
  const detail = await getPropertyDetail(slug);
  if (!detail) return { status: "error", message: "This opportunity is no longer available." };

  const parsed = enquiryForm.safeParse({
    topic: formData.get("topic") ?? undefined,
    contactMethod: formData.get("contactMethod") ?? undefined,
    phone: formData.get("phone") ?? undefined,
    message: formData.get("message") ?? "",
  });
  if (!parsed.success) return { status: "error", fieldErrors: firstErrors(parsed.error.issues) };
  if (await enquiryLimitReached(user.id)) {
    return { status: "error", message: "You have sent several enquiries in the last hour. Please try again later." };
  }

  await createEnquiry({
    userId: user.id,
    propertyId: detail.id,
    topic: parsed.data.topic,
    contactMethod: parsed.data.contactMethod,
    phone: parsed.data.contactMethod === "phone" ? parsed.data.phone : null,
    message: parsed.data.message,
  });
  await recordAuditEvent({
    eventType: "enquiry_sent",
    userId: user.id,
    request: getRequestInfo(await headers()),
    details: { property: detail.listing.referenceCode, topic: parsed.data.topic },
  });
  revalidatePath(`/opportunities/${slug}`);
  return { status: "success", message: "Thank you. A member of the Knight Frank team will be in touch within one working day." };
}
