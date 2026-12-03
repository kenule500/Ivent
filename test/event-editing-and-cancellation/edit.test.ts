import { describe, expect, test } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import { renderLifecycleEmail } from "../../convex/lifecycleTemplates";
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
    });

    return { ownerId, attendeeId, eventId, registrationId, startDate };
  });

  return { t, ...ids };
}

type Setup = Awaited<ReturnType<typeof setup>>;

function snapshot(t: Setup["t"]) {
  return t.run(async (ctx) => ({
    events: await ctx.db.query("events").collect(),
    registrations: await ctx.db.query("registrations").collect(),
    logs: await ctx.db.query("auditLogs").collect(),
    emails: await ctx.db.query("emailEvents").collect(),
  }));
}

const EDIT = {
  title: "Lagos Tech Summit",
  description: "A description that is long enough for testing.",
  category: "tech",
  locationType: "physical" as const,
  venue: "Eko Hotel",
  city: "Port Harcourt",
  state: "Rivers",
  country: "Nigeria",
  capacity: 10,
  ticketType: "free" as const,
};

describe("AC-001 TEST-001: the organizer edits a published event", () => {
  test("AC-001 TEST-001: the owner updates the title and description and the change is audited", async () => {
    const { t, eventId } = await setup();

    const result = await t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
      eventId,
      ...EDIT,
      title: "Lagos Tech Summit 2026",
      description: "An updated description that is comfortably long enough.",
    });

    expect(result.changedFields).toContain("title");
    expect(result.changedFields).toContain("description");

    const state = await snapshot(t);
    expect(state.events[0].title).toBe("Lagos Tech Summit 2026");
    expect(state.events[0].description).toBe(
      "An updated description that is comfortably long enough."
    );

    const log = state.logs.find((entry) => entry.action === "event.updated");
    expect(log?.actorName).toBe(ownerIdentity.name);
    expect(log?.targetType).toBe("event");
  });

  test("AC-001 TEST-002: the slug never changes, so shared links keep working", async () => {
    const { t, eventId } = await setup();
    const before = await snapshot(t);

    await expect(
      t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
        eventId,
        ...EDIT,
        slug: "a-brand-new-slug",
      })
    ).rejects.toThrow(/slug cannot be changed/i);

    const after = await snapshot(t);
    expect(after.events[0].slug).toBe(before.events[0].slug);
  });

  test("AC-001 TEST-002: organizerId and status cannot be changed by an edit", async () => {
    const { t, eventId, attendeeId } = await setup();

    await expect(
      t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
        eventId,
        organizerId: attendeeId,
      })
    ).rejects.toThrow(/organizerId cannot be changed/i);

    await expect(
      t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
        eventId,
        status: "cancelled",
      })
    ).rejects.toThrow(/status cannot be changed/i);
  });
});

describe("AC-002 TEST-003: only the owner or a co-organizer may edit", () => {
  test("AC-002 TEST-003: a check-in member cannot edit or cancel the event", async () => {
    const { t, eventId } = await setup();

    await expect(
      t.withIdentity(staffIdentity).mutation(api.eventEditing.updateEvent, { eventId, title: "Hijacked" })
    ).rejects.toThrow(/access denied/i);

    await expect(
      t.withIdentity(staffIdentity).mutation(api.eventEditing.cancelEvent, { eventId })
    ).rejects.toThrow(/access denied/i);
  });

  test("AC-002 TEST-003: a published event is reachable by co-organizers and denied to everyone else", async () => {
    const { t, eventId } = await setup();

    const coResult = await t.withIdentity(coIdentity).mutation(api.eventEditing.updateEvent, {
      eventId,
      ...EDIT,
      venue: "Eko Hotel, Hall 2",
    });
    expect(coResult.changedFields).toContain("venue");

    await expect(
      t.withIdentity(attendeeIdentity).mutation(api.eventEditing.updateEvent, { eventId, title: "Nope" })
    ).rejects.toThrow(/access denied/i);
  });
});

describe("AC-003 TEST-004: date validation", () => {
  test("AC-003 TEST-004: an event cannot be moved into the past", async () => {
    const { t, eventId } = await setup();

    await expect(
      t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
        eventId,
        startDate: Date.now() - DAY,
        endDate: Date.now() + HOUR,
      })
    ).rejects.toThrow(/cannot be moved into the past/i);
  });

  test("AC-003 TEST-004: an event must still end after it starts", async () => {
    const { t, eventId } = await setup();

    await expect(
      t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
        eventId,
        startDate: Date.now() + 5 * DAY,
        endDate: Date.now() + 4 * DAY,
      })
    ).rejects.toThrow(/end after it starts/i);
  });
});

describe("AC-004 TEST-005: capacity cannot drop below the confirmed count", () => {
  test("AC-004 TEST-005: lowering capacity under the confirmed registrations is refused", async () => {
    const { t, eventId } = await setup();

    await expect(
      t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, { eventId, capacity: 0 })
    ).rejects.toThrow(/capacity cannot be lower/i);

    const state = await snapshot(t);
    expect(state.events[0].capacity).toBe(10);
  });

  test("AC-004 TEST-005: raising capacity on an edit succeeds", async () => {
    const { t, eventId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, { eventId, capacity: 25 });

    const state = await snapshot(t);
    expect(state.events[0].capacity).toBe(25);
  });
});

describe("AC-005 TEST-006: a date change schedules one reschedule notice per attendee", () => {
  test("AC-005 TEST-006: moving the start date schedules a reschedule notice for the confirmed attendee", async () => {
    const { t, eventId, registrationId, startDate } = await setup();
    const newStart = startDate + DAY;

    const result = await t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
      eventId,
      startDate: newStart,
      endDate: newStart + 4 * HOUR,
    });

    expect(result.changedFields).toContain("startDate");
    expect(result.notified).toBe(1);
    expect(result.pending).toBe(false);

    const scheduled = await t.run(async (ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].args[0]).toMatchObject({
      registrationId,
      template: "reschedule_notice",
      previousEventDate: startDate,
    });
  });

  test("AC-005 TEST-007: an edit with no date change notifies nobody", async () => {
    const { t, eventId } = await setup();

    const result = await t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
      eventId,
      ...EDIT,
      venue: "New Venue",
    });

    expect(result.notified).toBe(0);
    const scheduled = await t.run(async (ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled).toHaveLength(0);
  });

  test("AC-005 TEST-007: an identical edit is a no-op that writes no audit entry", async () => {
    const { t, eventId } = await setup();

    const first = await t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
      eventId,
      ...EDIT,
      venue: "Another Venue",
    });
    expect(first.notified).toBe(0);

    const second = await t.withIdentity(ownerIdentity).mutation(api.eventEditing.updateEvent, {
      eventId,
      ...EDIT,
      venue: "Another Venue",
    });

    expect(second.changedFields).toEqual([]);

    const state = await snapshot(t);
    expect(state.logs.filter((entry) => entry.action === "event.updated")).toHaveLength(1);
  });
});
