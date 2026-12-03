import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { internalMutation } from "./_generated/server";
import { secureMutation } from "./helpers";
import { logAdminAction } from "./audit";
import { requireEventCapability } from "./eventAccess";
import { normalizeEventFields } from "./eventFields";
import type { LifecycleTemplate } from "./lifecycleTemplates";

/** Event lifecycle (BP-009): edit, cancel, and reinstate a published event. */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Cancelling notifies every confirmed attendee of an event that has not ended. */
const CANCELLATION_WINDOW_MS = DAY_MS;

/** Upper bound on sends the edit/cancel mutation itself schedules (NFR-002). */
const MAX_MUTATION_SENDS = 500;

/** Scheduled: one reschedule notice per confirmed registration. */
const SEND_DELAY_MS = 2 * 60 * 1000;

const NOTICE_DRAIN_INTERVAL_MS = 60 * 1000;

/** Fields a reschedule notice announces a change to. */
const DATE_FIELDS = new Set(["startDate", "endDate"]);

type LifecycleStatus = "published" | "cancelled";

export function eventStatus(event: Doc<"events">): LifecycleStatus {
  // Absent reads as published so rows written before this version keep working.
  return event.status === "cancelled" ? "cancelled" : "published";
}

export function isEventCancelled(event: Doc<"events">): boolean {
  return eventStatus(event) === "cancelled";
}

export function isEventEnded(event: Doc<"events">): boolean {
  return event.endDate < Date.now();
}

interface ChangeDiff {
  changedFields: string[];
  previousDates: Record<string, number>;
  datesChanged: boolean;
}

interface FieldDiff {
 changedFields: string[];
 previousDates: Record<string, number>;
}

/** Field names that differ from the stored row (FR-016). */
function findDifferences(
 event: Doc<"events">,
 next: Record<string, unknown>
): FieldDiff {
 const changedFields: string[] = [];
 const previousDates: Record<string, number> = {};

 for (const [field, value] of Object.entries(next)) {
 const current = (event as unknown as Record<string, unknown>)[field];
 if (JSON.stringify(current) === JSON.stringify(value)) continue;

 changedFields.push(field);
 if (DATE_FIELDS.has(field)) previousDates[field] = current as number;
 }

 return { changedFields, previousDates };
}

/** Compare the editable subset, ignoring the bookkeeping timestamp. */
function diffEvent(
 event: Doc<"events">,
 next: Record<string, unknown>
): ChangeDiff {
 const differences = findDifferences(event, next);
 const changedFields = differences.changedFields.filter(
 (field) => field !== "updatedAt"
 );

 return {
 changedFields,
 previousDates: differences.previousDates,
 datesChanged: changedFields.some((field) => DATE_FIELDS.has(field)),
 };
}

/** Confirmed registrations, capped so one mutation cannot fan out unboundedly. */
async function confirmedRegistrations(
  ctx: MutationCtx,
  eventId: Id<"events">,
  limit: number
) {
  return await ctx.db
    .query("registrations")
    .withIndex("by_event_status", (q) =>
      q.eq("eventId", eventId).eq("status", "confirmed")
    )
    .take(limit);
}

type NoticeTemplate = Extract<
  LifecycleTemplate,
  "reschedule_notice" | "event_cancelled"
>;

/**
* Schedule notice dispatches for one event revision (FR-010, FR-011, NFR-002).
*
* The first MAX_MUTATION_SENDS registrations are scheduled here; the event keeps a
* cursor so the notice drain picks up the remainder rather than the request.
*/
async function scheduleNotice(
  ctx: MutationCtx,
  event: Doc<"events">,
  template: NoticeTemplate,
  revision: number,
  delayMs: number,
  previousEventDate?: number
) {
  const registrations = await confirmedRegistrations(
    ctx,
    event._id,
    MAX_MUTATION_SENDS + 1
  );

  const batch = registrations.slice(0, MAX_MUTATION_SENDS);

  for (const registration of batch) {
    await ctx.scheduler.runAfter(delayMs, internal.lifecycleEmails.sendLifecycleEmail, {
      registrationId: registration._id,
      template,
      revision,
      previousEventDate,
    });
  }

  const hasRemainder = registrations.length > MAX_MUTATION_SENDS;

  await ctx.db.patch(event._id, {
    pendingNoticeTemplate: hasRemainder ? template : undefined,
    pendingNoticeRevision: hasRemainder ? revision : undefined,
 pendingNoticePreviousDate: hasRemainder ? previousEventDate : undefined,
    pendingNoticeCursor: hasRemainder ? batch[batch.length - 1].registeredAt : undefined,
  });

  return { scheduled: batch.length, pending: hasRemainder };
}

/**
* Drain the remainder of a notice fan-out (T4.3).
*
* Safe to run repeatedly: each dispatch claims its idempotency row before sending.
*/
export const runNoticeDrain = internalMutation({
  args: {},
  handler: async (ctx) => {
    const events = await ctx.db
      .query("events")
      .withIndex("by_pendingNotice", (q) =>
        q.eq("pendingNoticeTemplate", "reschedule_notice")
      )
      .take(20);

    const cancelledEvents = await ctx.db
      .query("events")
      .withIndex("by_pendingNotice", (q) =>
        q.eq("pendingNoticeTemplate", "event_cancelled")
      )
      .take(20);

    let processed = 0;

    for (const event of [...events, ...cancelledEvents]) {
      const template = event.pendingNoticeTemplate as NoticeTemplate | undefined;
      const revision = event.pendingNoticeRevision;
      if (!template || revision === undefined) continue;

      const registrations = await confirmedRegistrations(
        ctx,
        event._id,
        MAX_MUTATION_SENDS + 1
      );

      const remaining = registrations.filter(
        (registration) => registration.registeredAt > (event.pendingNoticeCursor ?? 0)
      );
      const batch = remaining.slice(0, MAX_MUTATION_SENDS);

      for (const registration of batch) {
        await ctx.scheduler.runAfter(
          0,
          internal.lifecycleEmails.sendLifecycleEmail,
          {
            registrationId: registration._id,
            template,
            revision,
 previousEventDate: event.pendingNoticePreviousDate,
          }
        );
      }
      processed += batch.length;

      const hasRemainder = remaining.length > MAX_MUTATION_SENDS;
      const requestedAt = event.pendingNoticeCursor ?? 0;

      await ctx.db.patch(event._id, {
        pendingNoticeTemplate: hasRemainder ? template : undefined,
        pendingNoticeRevision: hasRemainder ? revision : undefined,
        pendingNoticeCursor: hasRemainder
          ? batch[batch.length - 1]?.registeredAt ?? requestedAt
          : undefined,
 pendingNoticePreviousDate: hasRemainder
 ? event.pendingNoticePreviousDate
 : undefined,
      });
    }

    return { processed };
  },
});

/** Fields that may never change through an edit (FR-002). */
const PROTECTED_FIELDS = [
  "slug",
  "organizerId",
  "registrationCount",
  "createdAt",
  "status",
] as const;

export const updateEvent = secureMutation({
  args: {
    eventId: v.id("events"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    category: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
    timezone: v.optional(v.string()),
    locationType: v.optional(v.union(v.literal("physical"), v.literal("online"))),
    venue: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    country: v.optional(v.string()),
    capacity: v.optional(v.number()),
    ticketType: v.optional(v.union(v.literal("free"), v.literal("paid"))),
    ticketPrice: v.optional(v.number()),
    currency: v.optional(v.string()),
    coverImage: v.optional(v.string()),
    themeColor: v.optional(v.string()),
    sponsors: v.optional(
      v.array(v.object({ name: v.string(), logo: v.optional(v.string()) }))
    ),
    // Rejected rather than ignored, so a caller cannot believe it changed them.
    slug: v.optional(v.string()),
    organizerId: v.optional(v.id("users")),
    status: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { event } = await requireEventCapability(
      ctx,
      args.eventId,
      ctx.user,
      "edit_event"
    );

    if (isEventCancelled(event)) {
      throw new Error("Reinstate this event before editing it.");
    }

    for (const field of PROTECTED_FIELDS) {
      if ((args as Record<string, unknown>)[field] !== undefined) {
        throw new Error(`${field} cannot be changed by an edit.`);
      }
    }

    const next = { ...args } as Record<string, unknown>;
    delete next.eventId;
    delete next.slug;
    delete next.organizerId;
    delete next.status;
    for (const key of Object.keys(next)) {
      if (next[key] === undefined) delete next[key];
    }

    const startDate = (next.startDate as number | undefined) ?? event.startDate;
    const endDate = (next.endDate as number | undefined) ?? event.endDate;
    if (endDate <= startDate) {
      throw new Error("The event must end after it starts.");
    }
    if (startDate < Date.now()) {
      throw new Error("The event cannot be moved into the past.");
    }

    if (next.title !== undefined && !(next.title as string).trim()) {
      throw new Error("Give the event a title.");
    }

    if (next.capacity !== undefined) {
      const confirmed = await confirmedRegistrations(ctx, event._id, 10000);
      if ((next.capacity as number) < confirmed.length) {
        throw new Error(
          `Capacity cannot be lower than the ${confirmed.length} confirmed registrations.`
        );
      }
    }

    const fields = await normalizeEventFields(ctx, {
      locationType:
        (next.locationType as "physical" | "online" | undefined) ??
        event.locationType,
      city: (next.city as string | undefined) ?? event.city,
      state: (next.state as string | undefined) ?? event.state,
      country: (next.country as string | undefined) ?? event.country,
      currency: (next.currency as string | undefined) ?? event.currency,
      sponsors:
        (next.sponsors as { name: string; logo?: string }[] | undefined) ??
        event.sponsors,
    });

    const patch = {
      ...next,
      city: fields.city,
      state: fields.state,
      country: fields.country,
      currency: fields.currency,
      sponsors: fields.sponsors,
      updatedAt: Date.now(),
    } as Record<string, unknown>;

    const diff = diffEvent(event, patch);

    if (diff.changedFields.length === 0) {
      return { changedFields: [], notified: 0, failed: 0, pending: false };
    }

    await ctx.db.patch(event._id, patch);

 // Record only the fields that actually changed (NFR-003).
 const recorded = findDifferences(event, patch);

    await logAdminAction(ctx, ctx.user, "event.updated", "event", event._id, event.title, {
 changedFields: recorded.changedFields,
 previousDates: recorded.previousDates,
    });

    // Only a moved date is worth telling attendees about (FR-010, AC-005).
    if (!diff.datesChanged) {
      return {
        changedFields: diff.changedFields,
        notified: 0,
        failed: 0,
        pending: false,
      };
    }

    const revision = (event.eventRevision ?? 0) + 1;
    await ctx.db.patch(event._id, { eventRevision: revision });

    const notice = await scheduleNotice(
      ctx,
      { ...event, eventRevision: revision },
      "reschedule_notice",
      revision,
      SEND_DELAY_MS,
 diff.previousDates.startDate
    );

    return {
      changedFields: diff.changedFields,
      notified: notice.scheduled,
      failed: 0,
      pending: notice.pending,
    };
  },
});

export const cancelEvent = secureMutation({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const { event } = await requireEventCapability(
      ctx,
      args.eventId,
      ctx.user,
      "cancel_event"
    );

    // Idempotent: a second cancellation changes nothing and notifies nobody.
    if (isEventCancelled(event)) {
      return { alreadyCancelled: true, notified: 0, failed: 0, pending: false };
    }

    if (isEventEnded(event)) {
      throw new Error("This event has already ended.");
    }

    const now = Date.now();
    const revision = (event.eventRevision ?? 0) + 1;

    await ctx.db.patch(event._id, {
      status: "cancelled",
      cancelledAt: now,
      cancelledBy: ctx.user._id,
      updatedAt: now,
      eventRevision: revision,
    });

    await logAdminAction(ctx, ctx.user, "event.cancelled", "event", event._id, event.title, {
      cancelledAt: now,
    });

    const notice = await scheduleNotice(
      ctx,
      { ...event, eventRevision: revision },
      "event_cancelled",
      revision,
      // Give the organizer a short window to notice a mistaken cancellation.
      CANCELLATION_WINDOW_MS,
    );

    return {
      alreadyCancelled: false,
      notified: notice.scheduled,
      failed: 0,
      pending: notice.pending,
    };
  },
});

export const reinstateEvent = secureMutation({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const { event } = await requireEventCapability(
      ctx,
      args.eventId,
      ctx.user,
      "cancel_event"
    );

    if (!isEventCancelled(event)) {
      return { reinstated: false };
    }

    if (isEventEnded(event)) {
      throw new Error("This event has already ended.");
    }

    await ctx.db.patch(event._id, {
      status: "published",
      cancelledAt: undefined,
      cancelledBy: undefined,
      updatedAt: Date.now(),
 // Any notice scheduled before this reinstatement is now stale.
 eventRevision: (event.eventRevision ?? 0) + 1,
      pendingNoticeTemplate: undefined,
      pendingNoticeRevision: undefined,
 pendingNoticePreviousDate: undefined,
      pendingNoticeCursor: undefined,
    });

    await logAdminAction(ctx, ctx.user, "event.reinstated", "event", event._id, event.title, {
      reinstatedAt: Date.now(),
    });

    return { reinstated: true };
  },
});
