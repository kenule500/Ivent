import { v } from "convex/values";
import { MutationCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";
import { secureQuery, secureMutation } from "./helpers";
import { internal } from "./_generated/api";
import {
  canViewFullAttendees,
  requireEventCapability,
} from "./eventAccess";
import { isEventCancelled, isEventEnded } from "./eventEditing";
import { logAdminAction } from "./audit";
import {
  validateRegistrationAnswers,
  type RegistrationAnswer,
  type RegistrationQuestion,
} from "../lib/registrationQuestions";

/** Fields a check-in staff member may see (no attendee email or account id). */
function toCheckInView(registration: Doc<"registrations">) {
  return {
    _id: registration._id,
    _creationTime: registration._creationTime,
    eventId: registration.eventId,
    attendeeName: registration.attendeeName,
    qrCode: registration.qrCode,
    checkedIn: registration.checkedIn,
    checkedInAt: registration.checkedInAt,
    status: registration.status,
    registeredAt: registration.registeredAt,
  };
}

/**
 * Attendee-facing projection. Answer values are deliberately absent: they are
 * organizer-only data and must not travel with ticket or check-registration
 * payloads (BP-007, FR-009).
 */
function toAttendeeView(registration: Doc<"registrations">) {
  return {
    _id: registration._id,
    _creationTime: registration._creationTime,
    eventId: registration.eventId,
    userId: registration.userId,
    attendeeName: registration.attendeeName,
    attendeeEmail: registration.attendeeEmail,
    qrCode: registration.qrCode,
    checkedIn: registration.checkedIn,
    checkedInAt: registration.checkedInAt,
    status: registration.status,
    emailOptOut: registration.emailOptOut,
    registeredAt: registration.registeredAt,
  };
}

// Cryptographically secure QR code generator
function generateQRCode() {
  return `EVT-${Date.now()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
}

/**
 * Count confirmed registrations from the source of truth. The denormalized
 * `events.registrationCount` is always written from this value, so it cannot
 * drift when a registration is cancelled or reactivated.
 */
async function countConfirmedRegistrations(
  ctx: MutationCtx,
  eventId: Id<"events">
) {
  const confirmed = await ctx.db
    .query("registrations")
    .withIndex("by_event_status", (q) =>
      q.eq("eventId", eventId).eq("status", "confirmed")
    )
    .collect();

  return confirmed.length;
}

export const registerForEvent = secureMutation({
  args: {
    eventId: v.id("events"),
    answers: v.optional(
      v.array(
        v.object({
          questionId: v.string(),
          values: v.array(v.string()),
        })
      )
    ),
  },
  rateLimitName: "registerForEvent",
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (!event) throw new Error("Event not found");
    if (isEventCancelled(event)) throw new Error("This event has been cancelled");
 if (isEventEnded(event)) throw new Error("This event has already ended");
 const confirmedCount = await countConfirmedRegistrations(ctx, args.eventId);
    if (confirmedCount >= event.capacity) throw new Error("Event is full");

    const existingRegistration = await ctx.db
      .query("registrations")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", args.eventId).eq("userId", ctx.user._id)
      )
      .unique();

    if (existingRegistration && existingRegistration.status === "confirmed") {
      throw new Error("You are already registered for this event");
    }

    const questions = (event.registrationQuestions ?? []) as RegistrationQuestion[];
    const answerValidation = validateRegistrationAnswers(
      questions,
      args.answers as RegistrationAnswer[] | undefined
    );
    if (!answerValidation.ok) {
      throw new Error(
        Object.values(answerValidation.errors)[0] ??
          "Your answers are not valid for this event."
      );
    }
    const answers = answerValidation.answers;

    const qrCode = generateQRCode();

    if (existingRegistration && existingRegistration.status === "cancelled") {
      await ctx.db.patch(existingRegistration._id, {
        status: "confirmed",
        checkedIn: false,
        qrCode,
        attendeeName: ctx.user.name,
        attendeeEmail: ctx.user.email,
        ...(answers.length > 0 ? { answers } : { answers: undefined }),
        registeredAt: Date.now(),
      });
      await ctx.db.patch(args.eventId, { registrationCount: confirmedCount + 1 });

      await ctx.scheduler.runAfter(
        0,
        internal.lifecycleEmails.sendLifecycleEmail,
        {
          registrationId: existingRegistration._id,
          template: "registration_confirmation",
        }
      );

      return existingRegistration._id;
    }

    const registrationId = await ctx.db.insert("registrations", {
      eventId: args.eventId,
      userId: ctx.user._id,
      attendeeName: ctx.user.name,
      attendeeEmail: ctx.user.email,
      qrCode,
      checkedIn: false,
      status: "confirmed",
      ...(answers.length > 0 ? { answers } : {}),
      registeredAt: Date.now(),
    });

    await ctx.db.patch(args.eventId, { registrationCount: confirmedCount + 1 });

    // Confirmation is scheduled, never awaited: provider latency must not
    // become registration latency (FR-002, NFR-002).
    await ctx.scheduler.runAfter(
      0,
      internal.lifecycleEmails.sendLifecycleEmail,
      { registrationId, template: "registration_confirmation" }
    );

    return registrationId;
  },
});

/**
 * Attendee email preference (FR-007).
 *
 * Turns reminders and follow-ups on or off for the caller's own registrations.
 * The registration confirmation is transactional and is not affected (NFR-001).
 */
export const setEmailPreference = secureMutation({
  args: { emailOptOut: v.boolean() },
  handler: async (ctx, args) => {
    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_user", (q) => q.eq("userId", ctx.user._id))
      .collect();

    for (const registration of registrations) {
      await ctx.db.patch(registration._id, { emailOptOut: args.emailOptOut });
    }

    return { updated: registrations.length, emailOptOut: args.emailOptOut };
  },
});

// Check if current user is registered for an event
export const checkRegistration = secureQuery({
  args: { eventId: v.id("events") },
    handler: async (ctx, args) => {
      const registration = await ctx.db
        .query("registrations")
        .withIndex("by_event_user", (q) =>
          q.eq("eventId", args.eventId).eq("userId", ctx.user._id)
        )
        .unique();

      return registration ? toAttendeeView(registration) : null;
    },
});

// Get user's registered tickets with event details
export const getMyRegistrations = secureQuery({
  args: {},
  handler: async (ctx) => {
    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_user", (q) => q.eq("userId", ctx.user._id))
      .order("desc")
      .collect();

    return await Promise.all(
      registrations.map(async (reg) => {
        const event = await ctx.db.get(reg.eventId);
        return {
          ...toAttendeeView(reg),
          event,
        };
      })
    );
  },
});

export const cancelRegistration = secureMutation({
  args: { registrationId: v.id("registrations") },
  handler: async (ctx, args) => {
    const registration = await ctx.db.get(args.registrationId);
    if (!registration) throw new Error("Registration not found");

    // Attendees may cancel their own registration. Organizers and
    // co-organizers may cancel on behalf of an attendee.
    const isSelf = registration.userId === ctx.user._id;
    const access = isSelf
      ? null
      : await requireEventCapability(
          ctx,
          registration.eventId,
          ctx.user,
          "cancel_registration"
        );

    if (registration.status === "cancelled") {
      throw new Error("Registration is already cancelled");
    }

    const event = await ctx.db.get(registration.eventId);
    if (!event) throw new Error("Event not found");

    await ctx.db.patch(args.registrationId, { status: "cancelled" });

    if (access) {
      await logAdminAction(
        ctx,
        ctx.user,
        "registration.cancelled",
        "registration",
        registration._id,
        registration.attendeeEmail,
        { eventId: registration.eventId, role: access.role }
      );
    }

    const confirmedCount = await countConfirmedRegistrations(
      ctx,
      registration.eventId
    );
    await ctx.db.patch(registration.eventId, {
      registrationCount: confirmedCount,
    });

    return { success: true };
  },
});

// Get event attendees (organizers only)
export const getEventRegistrations = secureQuery({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const { role } = await requireEventCapability(
      ctx,
      args.eventId,
      ctx.user,
      "view_check_in_fields"
    );

    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    return canViewFullAttendees(role)
      ? registrations
      : registrations.map(toCheckInView);
  },
});

// Check in attendee via QR Code (rate limited to prevent brute forcing)
export const checkInAttendee = secureMutation({
  args: { qrCode: v.string() },
  rateLimitName: "checkInRateLimit", // 👈 Protects against ticket brute-forcing
  handler: async (ctx, args) => {
    const registration = await ctx.db
      .query("registrations")
      .withIndex("by_qrCode", (q) => q.eq("qrCode", args.qrCode))
      .unique();

    // Return instead of throwing so the consumed rate-limit token commits.
    // A thrown mutation rolls back its own writes, which would let an attacker
    // keep guessing QR codes without ever hitting the brute-force limit.
    if (!registration || registration.status !== "confirmed") {
      return { success: false, message: "Invalid or cancelled QR code" };
    }

    const { event, role } = await requireEventCapability(
      ctx,
      registration.eventId,
      ctx.user,
      "check_in"
    );
    void event;

    if (registration.checkedIn) {
      return {
        success: false,
        message: "Already checked in",
        registration: canViewFullAttendees(role)
          ? registration
          : toCheckInView(registration),
      };
    }

    const checkedInAt = Date.now();
    await ctx.db.patch(registration._id, { checkedIn: true, checkedInAt });

    const updated = { ...registration, checkedIn: true, checkedInAt };

    return {
      success: true,
      message: "Check-in successful",
      registration: canViewFullAttendees(role)
        ? updated
        : toCheckInView(updated),
    };
  },
});
