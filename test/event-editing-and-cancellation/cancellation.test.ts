import { describe, expect, test } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import { createConvexTest, identityFor } from "../helpers/convex";
import { seedEvent, seedRegistration, seedUser } from "../helpers/seed";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const ownerIdentity = identityFor("token|owner", "Owner", "owner@example.com");
const staffIdentity = identityFor("token|staff", "Door Staff", "staff@example.com");

async function setup() {
  const t = createConvexTest();

  const ids = await t.run(async (ctx) => {
    const ownerId = await seedUser(ctx, {
      name: ownerIdentity.name,
      tokenIdentifier: ownerIdentity.tokenIdentifier,
      email: ownerIdentity.email,
    });
    const staffId = await seedUser(ctx, {
      name: staffIdentity.name,
      tokenIdentifier: staffIdentity.tokenIdentifier,
      email: staffIdentity.email,
    });
    const attendeeId = await seedUser(ctx, { tokenIdentifier: "token|attendee", email: "attendee@example.com" });

    const startDate = Date.now() + 3 * DAY;
    const eventId = await seedEvent(ctx, ownerId, {
      title: "Lagos Tech Summit",
      registrationCount: 1,
      startDate,
      endDate: startDate + 4 * HOUR,
    });

    await ctx.db.insert("eventMembers", {
      eventId,
      userId: staffId,
      role: "check_in",
      invitedBy: ownerId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    const registrationId = await seedRegistration(ctx, eventId, attendeeId);

    return { ownerId, staffId, eventId, registrationId };
  });

  return { t, ...ids };
}

function snapshot(t: ReturnType<typeof createConvexTest>) {
  return t.run(async (ctx) => ({
    events: await ctx.db.query("events").collect(),
    registrations: await ctx.db.query("registrations").collect(),
    logs: await ctx.db.query("auditLogs").collect(),
  }));
}

describe("AC-006 TEST-008: cancelling an event", () => {
  test("AC-009 TEST-008: cancelling keeps the row, the registrations, and the audit trail", async () => {
    const { t, eventId, registrationId } = await setup();

    const result = await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });

    expect(result.alreadyCancelled).toBe(false);
    expect(result.notified).toBe(1);

    const state = await snapshot(t);
    const event = state.events[0];
    expect(event.status).toBe("cancelled");
    expect(event.cancelledAt).toBeTypeOf("number");
    expect(event.slug).toBe(state.events[0].slug);

    // Soft cancellation: nothing is deleted.
    expect(state.registrations).toHaveLength(1);
    expect(state.registrations[0]._id).toBe(registrationId);
    expect(state.logs.some((entry) => entry.action === "event.cancelled")).toBe(true);
  });

  test("AC-012 TEST-008: a cancelled event cannot be cancelled again", async () => {
    const { t, eventId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });
    const second = await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });

    expect(second.alreadyCancelled).toBe(true);
    expect(second.notified).toBe(0);

    const state = await snapshot(t);
    expect(state.logs.filter((entry) => entry.action === "event.cancelled")).toHaveLength(1);
  });

  test("AC-013 TEST-008: a check-in member cannot cancel the event", async () => {
    const { t, eventId } = await setup();

    await expect(
      t.withIdentity(staffIdentity).mutation(api.eventEditing.cancelEvent, { eventId })
    ).rejects.toThrow(/access denied/i);
  });
});

describe("AC-012 TEST-009: cancellation notice recipients", () => {
  test("AC-012 TEST-009: the cancellation notice reaches confirmed and opted-out attendees, not cancelled registrations", async () => {
    const t = createConvexTest();

    const ids = await t.run(async (ctx) => {
      const ownerId = await seedUser(ctx, {
        name: ownerIdentity.name,
        tokenIdentifier: ownerIdentity.tokenIdentifier,
        email: ownerIdentity.email,
      });
      const confirmedId = await seedUser(ctx, { tokenIdentifier: "token|c1", email: "c1@example.com" });
      const optedOutId = await seedUser(ctx, { tokenIdentifier: "token|c2", email: "c2@example.com" });
      const droppedId = await seedUser(ctx, { tokenIdentifier: "token|c3", email: "c3@example.com" });

      const startDate = Date.now() + 3 * DAY;
      const eventId = await seedEvent(ctx, ownerId, {
        startDate,
        endDate: startDate + 4 * HOUR,
        registrationCount: 2,
      });

      const confirmed = await seedRegistration(ctx, eventId, confirmedId, {
        attendeeEmail: "c1@example.com",
      });
      const optedOut = await seedRegistration(ctx, eventId, optedOutId, {
        attendeeEmail: "c2@example.com",
        emailOptOut: true,
      });
      await seedRegistration(ctx, eventId, droppedId, {
        attendeeEmail: "c3@example.com",
        status: "cancelled",
      });

      return { ownerId, eventId, confirmed, optedOut };
    });

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId: ids.eventId });

    const scheduled = await t.run(async (ctx) => ctx.db.system.query("_scheduled_functions").collect());
    const targets = scheduled.map((job) => (job.args[0] as { registrationId: string }).registrationId);

    expect(scheduled).toHaveLength(2);
    expect(targets).toEqual(expect.arrayContaining([ids.confirmed, ids.optedOut]));
  });

  test("AC-012 TEST-009: the cancellation notice is dispatched a day later so a mistake can be undone", async () => {
    const { t, eventId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });

    const scheduled = await t.run(async (ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].scheduledTime - Date.now()).toBeGreaterThanOrEqual(DAY - 60_000);
  });
});

describe("AC-009 TEST-010: an ended event cannot be cancelled", () => {
  test("AC-009 TEST-010: cancelling a past event is refused", async () => {
    const { t, ownerId } = await setup();
    const eventId = await t.run(async (ctx) => {
      const past = Date.now() - 3 * DAY;
      return seedEvent(ctx, ownerId, { startDate: past, endDate: past + HOUR });
    });

    await expect(
      t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId })
    ).rejects.toThrow(/already ended/i);
  });
});

describe("AC-015 TEST-011: reinstating a cancellation", () => {
  test("AC-015 TEST-011: reinstating publishes the event again and clears the cancellation", async () => {
    const { t, eventId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });
    const result = await t.withIdentity(ownerIdentity).mutation(api.eventEditing.reinstateEvent, { eventId });

    expect(result.reinstated).toBe(true);

    const state = await snapshot(t);
    expect(state.events[0].status).toBe("published");
    expect(state.events[0].cancelledAt).toBeUndefined();
    expect(state.logs.some((entry) => entry.action === "event.reinstated")).toBe(true);
  });

  test("AC-015 TEST-011: reinstating a published event is a no-op", async () => {
    const { t, eventId } = await setup();

    const result = await t.withIdentity(ownerIdentity).mutation(api.eventEditing.reinstateEvent, { eventId });

    expect(result.reinstated).toBe(false);
    const state = await snapshot(t);
    expect(state.events[0].status).toBeUndefined();
  });
});

describe("AC-010 TEST-012: a cancelled event keeps resolving at its slug", () => {
test("AC-010 TEST-012: the cancelled event resolves by slug and drops out of browsing", async () => {
  const { t, eventId } = await setup();

  const before = await t.query(api.explore.getPopularEvents, {});
  expect(before.map((event) => event._id)).toContain(eventId);

  await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });

  const stored = await t.run(async (ctx) => await ctx.db.get(eventId));
  expect(stored?.status).toBe("cancelled");
  const page = await t.query(api.events.getEventBySlug, { slug: stored!.slug });
  expect(page?._id).toBe(eventId);
  expect(page?.status).toBe("cancelled");

  const after = await t.query(api.explore.getPopularEvents, {});
  expect(after.map((event) => event._id)).not.toContain(eventId);
});
});

describe("AC-006 TEST-021: an opt-out suppresses only optional notices", () => {
  test("AC-006 TEST-021: a reschedule notice is skipped for an opted-out attendee", async () => {
    const { t, eventId, registrationId } = await setup();

    await t.run(async (ctx) => ctx.db.patch(registrationId, { emailOptOut: true }));
    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
      eventId,
      startDate: Date.now() + 5 * DAY,
      endDate: Date.now() + 5 * DAY + 4 * HOUR,
    });

    const result = await t.action(internal.lifecycleEmails.sendLifecycleEmail, {
      registrationId,
      template: "reschedule_notice",
      revision: 2,
    });

    expect(result.status).toBe("skipped");
    const rows = await t.run(async (ctx) => ctx.db.query("emailEvents").collect());
    expect(rows).toHaveLength(0);
  });
});

describe("AC-007 TEST-013: an email failure never rolls back the event change", () => {
  test("AC-007 TEST-013: a failed cancellation notice is recorded and the event stays cancelled", async () => {
    const { t, eventId, registrationId } = await setup();

    await t.run(async (ctx) => ctx.db.patch(registrationId, { emailOptOut: true }));

    const cancelled = await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, {
      eventId,
    });
    expect(cancelled.alreadyCancelled).toBe(false);

    // The cancellation template is transactional: the opt-out must not stop it.
    const result = await t.action(internal.lifecycleEmails.sendLifecycleEmail, {
      registrationId,
      template: "event_cancelled",
    });

    expect(result.status).not.toBe("skipped");

    const state = await snapshot(t);
    expect(state.events[0].status).toBe("cancelled");

    const rows = await t.run(async (ctx) => ctx.db.query("emailEvents").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("failed");
    expect(rows[0].template).toBe("event_cancelled");
  });
});

