// Investment Memorandum download. Only for a signed-in investor who has signed the NDA for
// this property; each download is logged.
import { auth } from "@/lib/auth/auth";
import { recordAuditEvent } from "@/lib/auth/audit";
import { getRequestInfo } from "@/lib/auth/request-info";
import { ndaSignedAt, recordMemorandumDownload } from "@/lib/portal/investor-activity";
import { buildMemorandum } from "@/lib/portal/memorandum";
import { getPropertyDetail } from "@/lib/portal/property-detail";
import { getCurrencyTable } from "@/lib/portal/queries";

export async function GET(request: Request, { params }: RouteContext<"/api/investment-memorandum/[slug]">) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session || session.user.banned) return new Response("Not signed in", { status: 401 });

  const { slug } = await params;
  const detail = await getPropertyDetail(slug);
  if (!detail) return new Response("Not found", { status: 404 });
  const signedAt = await ndaSignedAt(session.user.id, detail.id);
  if (!signedAt) {
    return new Response("Sign the confidentiality agreement for this property first", { status: 403 });
  }

  const pdf = await buildMemorandum(
    detail,
    { name: session.user.name, company: session.user.company ?? null, preparedAt: new Date(), ndaSignedAt: signedAt },
    await getCurrencyTable(),
  );
  await recordMemorandumDownload(session.user.id, detail.id);
  await recordAuditEvent({
    eventType: "im_downloaded",
    userId: session.user.id,
    request: getRequestInfo(request.headers),
    details: { property: detail.listing.referenceCode },
  });

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Knight-Frank-IM-${detail.listing.referenceCode}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
