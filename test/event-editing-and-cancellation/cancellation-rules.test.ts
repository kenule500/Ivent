import { describe, expect, test } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import { createConvexTest, identityFor } from "../helpers/convex";
import { seedEvent, seedRegistration, seedUser } from "../helpers/seed";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const ownerIdentity = identityFor("token|owner", "Owner", "owner@example.com");
const coIdentity = identityFor("token|co", "Co Organizer", "co@example.com");
const staffIdentity = identityFor("token|staff", "Door Staff", "staff@example.com");
const attendeeIdentity = identityFor("token|attendee", "Ada Lovelace", "ada@example.com");

async function setup() {
  const t = createConvexTest();

  const ids = await t.run(async (ctx) => {
    const ownerId = await seedUser(ctx, {
      name: ownerIdentity.name,
      tokenIdentifier: ownerIdentity.tokenIdentifier,
      email: ownerIdentity.email,
    });
    const coId = await seedUser(ctx, {
      name: coIdentity.name,
      tokenIdentifier: coIdentity.tokenIdentifier,
      email: coIdentity.email,
    });
    const staffId = await seedUser(ctx, {
      name: staffIdentity.name,
      tokenIdentifier: staffIdentity.tokenIdentifier,
      email: staffIdentity.email,
    });
    const attendeeId = await seedUser(ctx, {
      name: attendeeIdentity.name,
      tokenIdentifier: attendeeIdentity.tokenIdentifier,
      email: attendeeIdentity.email,
    });

    const startDate = Date.now() + 3 * DAY;
    const eventId = await seedEvent(ctx, ownerId, {
      title: "Lagos Tech Summit",
      registrationCount: 1,
      startDate,
      endDate: startDate + 4 * HOUR,
    });

    await ctx.db.insert("eventMembers", {
      eventId,
      userId: coId,
      role: "co_organizer",
      invitedBy: ownerId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    await ctx.db.insert("eventMembers", {
      eventId,
      userId: staffId,
      role: "check_in",
      invitedBy: ownerId,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    const registrationId = await seedRegistration(ctx, eventId, attendeeId, {
      attendeeName: attendeeIdentity.name,
      attendeeEmail: attendeeIdentity.email,
      qrCode: "EVT-EDITING-TEST",
    });

    return { ownerId, coId, staffId, attendeeId, eventId, registrationId, startDate };
  });

  return { t, ...ids };
}

type Setup = Awaited<ReturnType<typeof setup>>;

function snapshot(t: Setup["t"]) {
  return t.run(async (ctx) => ({
    events: await ctx.db.query("events").collect(),
    registrations: await ctx.db.query("registrations").collect(),
    logs: await ctx.db.query("auditLogs").collect(),
  }));
}

describe("AC-011 TEST-013: a cancelled event refuses new registrations", () => {
  test("AC-011 TEST-013: registering for a cancelled event fails and leaves the count alone", async () => {
    const { t, eventId, coId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });

    await expect(
      t.withIdentity(coIdentity).mutation(api.registrations.registerForEvent, { eventId })
    ).rejects.toThrow(/cancelled/i);

    const state = await snapshot(t);
    expect(state.events[0].registrationCount).toBe(1);
    expect(state.registrations.filter((r) => r.userId === coId)).toHaveLength(0);
  });
});

describe("AC-012 TEST-014: exactly one cancellation notice per attendee", () => {
  test("AC-012 TEST-014: cancelling twice does not schedule a second notice", async () => {
    const { t, eventId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });
    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });

    const scheduled = await t.run(async (ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].args[0]).toMatchObject({ template: "event_cancelled" });
  });
});

describe("AC-013 TEST-015: cancellation is owner-only", () => {
  test("AC-013 TEST-015: a co-organizer cannot cancel the event", async () => {
    const { t, eventId } = await setup();

    await expect(
      t.withIdentity(coIdentity).mutation(api.eventEditing.cancelEvent, { eventId })
    ).rejects.toThrow(/access denied/i);

    const state = await snapshot(t);
    expect(state.events[0].status).toBeUndefined();
    expect(state.logs.some((entry) => entry.action === "event.cancelled")).toBe(false);
  });
});

describe("AC-014 TEST-016: check-in still works for a cancelled event", () => {
  test("AC-014 TEST-016: a door staff member can still check an attendee in after cancellation", async () => {
    const { t, eventId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });

    const result = await t.withIdentity(staffIdentity).mutation(api.registrations.checkInAttendee, {
      qrCode: "EVT-EDITING-TEST",
    });

    expect(result.success).toBe(true);

    const state = await snapshot(t);
    expect(state.registrations[0].checkedIn).toBe(true);
  });
});

describe("AC-015 TEST-017: reinstating reopens registration", () => {
  test("AC-015 TEST-017: after reinstatement a new attendee can register again", async () => {
    const { t, eventId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });
    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.reinstateEvent, { eventId });

    const registrationId = await t.withIdentity(coIdentity).mutation(api.registrations.registerForEvent, {
      eventId,
    });

    expect(registrationId).toBeTruthy();

    const state = await snapshot(t);
    expect(state.events[0].status).toBe("published");
    expect(state.registrations.some((r) => r.userId === state.registrations[0].userId)).toBe(true);
  });

  test("AC-015 TEST-017: reinstatement is audited with the actor and time", async () => {
    const { t, eventId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });
    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.reinstateEvent, { eventId });

    const state = await snapshot(t);
    const log = state.logs.find((entry) => entry.action === "event.reinstated");
    expect(log?.actorName).toBe(ownerIdentity.name);
    expect(log?.createdAt).toBeTypeOf("number");
  });
});

test("AC-015 TEST-017: reinstatement supersedes a pending cancellation notice", async () => {
  const { t, eventId, registrationId } = await setup();

  await t.withIdentity(ownerIdentity).mutation(api.eventEditing.cancelEvent, { eventId });
  await t.withIdentity(ownerIdentity).mutation(api.eventEditing.reinstateEvent, { eventId });

  const result = await t.action(internal.lifecycleEmails.sendLifecycleEmail, {
    registrationId,
    template: "event_cancelled",
    revision: 1,
  });

  expect(result).toEqual({ status: "skipped", reason: "superseded" });
  const sent = await t.run(async (ctx) =>
    ctx.db.query("emailEvents").collect()
  );
  expect(sent.filter((row) => row.registrationId === registrationId)).toHaveLength(0);
});

describe("AC-016 TEST-018: the audit row is precise but not leaky", () => {
  test("AC-016 TEST-018: the audit row names the changed fields and the old and new dates", async () => {
    const { t, eventId, startDate } = await setup();
    const newStart = startDate + DAY;

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
      eventId,
      startDate: newStart,
      endDate: newStart + 4 * HOUR,
      title: "Lagos Tech Summit Reloaded",
    });

    const state = await snapshot(t);
    const log = state.logs.find((entry) => entry.action === "event.updated");
    const metadata = log?.metadata as Record<string, unknown> | undefined;

    expect(metadata?.changedFields).toEqual(expect.arrayContaining(["startDate", "endDate", "title"]));
    expect(metadata?.previousDates).toMatchObject({ startDate, endDate: startDate + 4 * HOUR });

    // NFR-003: names and dates only, never attendee personal data.
    expect(JSON.stringify(metadata)).not.toContain(attendeeIdentity.email);
    expect(JSON.stringify(metadata)).not.toContain(attendeeIdentity.name);
  });
});
