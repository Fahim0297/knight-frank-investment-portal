"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getPropertyDetail } from "@/lib/portal/property-detail";
import { addToShortlist, removeFromShortlist, SHORTLIST_LIMIT } from "@/lib/portal/shortlist";

const input = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,120}$/), shortlisted: z.boolean() });

export async function setShortlistedAction(slug: string, shortlisted: boolean): Promise<{ ok: boolean; message?: string }> {
  const parsed = input.safeParse({ slug, shortlisted });
  if (!parsed.success) return { ok: false, message: "That opportunity could not be found." };
  const { user } = await requireUser();
  const detail = await getPropertyDetail(parsed.data.slug);
  if (!detail) return { ok: false, message: "This opportunity is no longer available." };

  if (parsed.data.shortlisted) {
    if (!(await addToShortlist(user.id, detail.id))) {
      return { ok: false, message: `Your shortlist holds up to ${SHORTLIST_LIMIT} opportunities. Remove one to add another.` };
    }
  } else {
    await removeFromShortlist(user.id, detail.id);
  }
  // The shortlist count in the top bar and the hearts on every page change
  revalidatePath("/", "layout");
  return { ok: true };
}
