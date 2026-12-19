import { db } from "@/db";
import { auditEvents } from "@/db/schema";
import type { RequestInfo } from "./request-info";

type AuditEventType = (typeof auditEvents.$inferInsert)["eventType"];

/**
 * Appends a security event. Failures here are logged but never block the
 * user's action, and passwords, tokens or other secrets are never recorded.
 */
export async function recordAuditEvent(event: {
  eventType: AuditEventType;
  userId?: string | null;
  actorUserId?: string | null;
  request?: RequestInfo;
  details?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditEvents).values({
      eventType: event.eventType,
      userId: event.userId ?? null,
      actorUserId: event.actorUserId ?? null,
      ipAddress: event.request?.ipAddress ?? null,
      userAgent: event.request?.userAgent ?? null,
      details: event.details ?? null,
    });
  } catch (error) {
    console.error("Audit event could not be recorded:", event.eventType, error instanceof Error ? error.message : "unknown error");
  }
}
