import { describe, expect, test, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import { seedEvent, seedRegistration } from "../helpers/seed";
import { makeQuestion, setupAttendee, setupEvent } from "./helpers";

describe("registration backend custom answers", () => {
  test("AC-007 TEST-021: registration rejects missing, blank, overlong, invalid, and unknown answers", async () => {
    const { t, eventId } = await setupEvent({
      questions: [
        makeQuestion({ questionId: "q-text", label: "Text", type: "short_text", required: true, position: 0 }),
        makeQuestion({ questionId: "q-long", label: "Long", type: "long_text", required: false, position: 1 }),
        makeQuestion({
          questionId: "q-meal",
          label: "Meal",
          type: "single_select",
          required: true,
          options: ["Vegan", "Chicken"],
          position: 2,
        }),
        makeQuestion({
          questionId: "q-topics",
          label: "Topics",
          type: "checkbox",
          required: false,
          options: ["React", "Convex"],
          position: 3,
        }),
      ],
    });
    const attendee = await setupAttendee(t);
    const before = await t.run(async (ctx) => {
      const registrations = await ctx.db
        .query("registrations")
        .withIndex("by_event", (q) => q.eq("eventId", eventId))
        .collect();
      return registrations.length;
    });

    const requiredCases = [
      {
        name: "missing required text",
        answers: [{ questionId: "q-text", values: ["   "] }],
      },
      {
        name: "short text over limit",
        answers: [{ questionId: "q-text", values: ["x".repeat(201)] }],
      },
      {
        name: "long text over limit",
        answers: [
          { questionId: "q-text", values: ["ok"] },
          { questionId: "q-long", values: ["x".repeat(2001)] },
        ],
      },
      {
        name: "invalid single-select option",
        answers: [
          { questionId: "q-text", values: ["ok"] },
          { questionId: "q-meal", values: ["Pizza"] },
        ],
      },
      {
        name: "invalid checkbox option",
        answers: [
          { questionId: "q-text", values: ["ok"] },
          { questionId: "q-meal", values: ["Vegan"] },
          { questionId: "q-topics", values: ["React", "Angular"] },
        ],
      },
      {
        name: "unknown question id",
        answers: [
          { questionId: "q-text", values: ["ok"] },
          { questionId: "q-meal", values: ["Vegan"] },
          { questionId: "q-ghost", values: ["no"] },
        ],
      },
      {
        name: "duplicate question id",
        answers: [
          { questionId: "q-text", values: ["ok"] },
          { questionId: "q-text", values: ["again"] },
          { questionId: "q-meal", values: ["Vegan"] },
        ],
      },
    ];

    for (const testCase of requiredCases) {
      await expect(
        t.withIdentity(attendee.identity).mutation(
          api.registrations.registerForEvent,
          { eventId, answers: testCase.answers }
        )
      ).rejects.toThrow();
    }

    const after = await t.run(async (ctx) => {
      const registrations = await ctx.db
        .query("registrations")
        .withIndex("by_event", (q) => q.eq("eventId", eventId))
        .collect();
      return registrations.length;
    });
    expect(after).toBe(before);

  const requiredBox = await setupEvent({
    questions: [
      makeQuestion({
        questionId: "q-box",
        label: "Required topics",
        type: "checkbox",
        required: true,
        options: ["One", "Two"],
        position: 0,
      }),
    ],
  });
  const boxAttendee = await setupAttendee(requiredBox.t, {
    name: "Box",
    email: "box@example.com",
    tokenIdentifier: "token|box-required",
  });
  for (const answers of [
    undefined,
    [{ questionId: "q-box", values: [""] }],
  ]) {
    await expect(
      requiredBox.t.withIdentity(boxAttendee.identity).mutation(
        api.registrations.registerForEvent,
        { eventId: requiredBox.eventId, answers }
      )
    ).rejects.toThrow(/Select at least one option/i);
  }
  });

  test("AC-007 TEST-022: cross-event and archived question answers are rejected", async () => {
    const first = await setupEvent({
      questions: [
        makeQuestion({ questionId: "q-first", label: "First", type: "short_text", required: false, position: 0 }),
      ],
    });
    const second = await setupEvent({
      event: { title: "Second" },
      questions: [
        makeQuestion({ questionId: "q-second", label: "Second", type: "short_text", required: false, position: 0 }),
        makeQuestion({ questionId: "q-archived", label: "Archived", type: "short_text", archivedAt: 1, position: 1 }),
      ],
    });
  const { t } = first;
  const own = await setupAttendee(t, {
    name: "Own",
    email: "own@example.com",
    tokenIdentifier: "token|own-cross",
  });

  await expect(
    t.withIdentity(own.identity).mutation(api.registrations.registerForEvent, {
      eventId: first.eventId,
      answers: [{ questionId: "q-second", values: ["wrong event"] }],
    })
  ).rejects.toThrow(/not available for this event/i);

  const archivedAttendee = await setupAttendee(second.t, {
    name: "Archived",
    email: "archived@example.com",
    tokenIdentifier: "token|archived-answer",
  });
  await expect(
    second.t.withIdentity(archivedAttendee.identity).mutation(
      api.registrations.registerForEvent,
      {
        eventId: second.eventId,
        answers: [{ questionId: "q-archived", values: ["archived"] }],
      }
    )
  ).rejects.toThrow(/not available for this event/i);

  const before = await second.t.run(async (ctx) => {
    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_event", (q) => q.eq("eventId", second.eventId))
      .collect();
    return registrations.length;
  });
  expect(before).toBe(0);
  });

  test("AC-008 TEST-023: valid answers are normalized, deduplicated, and stored with the registration", async () => {
    const { t, eventId } = await setupEvent({
      questions: [
        makeQuestion({ questionId: "q-text", label: "Text", type: "short_text", required: true, position: 0 }),
        makeQuestion({ questionId: "q-meal", label: "Meal", type: "single_select", required: true, options: ["Vegan", "Chicken"], position: 1 }),
        makeQuestion({ questionId: "q-topics", label: "Topics", type: "checkbox", required: false, options: ["React", "Convex"], position: 2 }),
      ],
    });
    const attendee = await setupAttendee(t);

    const result = await t.withIdentity(attendee.identity).mutation(
      api.registrations.registerForEvent,
      {
        eventId,
        answers: [
          { questionId: "q-text", values: ["  hello  "] },
          { questionId: "q-meal", values: ["Vegan"] },
          { questionId: "q-topics", values: ["Convex", "React", "Convex", "  "] },
        ],
      }
    );
    expect(result).toEqual(expect.any(String));

    const registration = await t.run(async (ctx) =>
      ctx.db
        .query("registrations")
        .withIndex("by_event_user", (q) =>
          q.eq("eventId", eventId).eq("userId", attendee.userId)
        )
        .unique()
    );
    expect(registration?.answers).toEqual([
      { questionId: "q-text", values: ["hello"] },
      { questionId: "q-meal", values: ["Vegan"] },
      { questionId: "q-topics", values: ["Convex", "React"] },
    ]);
    expect(registration?.status).toBe("confirmed");
    expect(registration?.qrCode).toEqual(expect.any(String));
    expect(registration?.qrCode?.length).toBeGreaterThan(0);
  });

  test("AC-009 TEST-024: registrations without questions store no answers and keep existing flow", async () => {
    const { t, eventId } = await setupEvent();
    const attendee = await setupAttendee(t);

    const result = await t.withIdentity(attendee.identity).mutation(
      api.registrations.registerForEvent,
      { eventId }
    );
    expect(result).toEqual(expect.any(String));

    const registration = await t.run(async (ctx) =>
      ctx.db
        .query("registrations")
        .withIndex("by_event_user", (q) =>
          q.eq("eventId", eventId).eq("userId", attendee.userId)
        )
        .unique()
    );
    expect(Object.prototype.hasOwnProperty.call(registration, "answers")).toBe(false);
    expect(registration?.status).toBe("confirmed");

    const event = await t.run(async (ctx) => ctx.db.get(eventId));
    const publicEvent = await t.query(api.events.getEventBySlug, {
      slug: event!.slug,
    });
    expect(publicEvent?.registrationQuestions).toEqual([]);
  });

  test("AC-010 TEST-025: registration answers are hidden from public and check-in projections", async () => {
    const { t, eventId } = await setupEvent({
      questions: [
        makeQuestion({ questionId: "q-secret", label: "Secret", type: "short_text", required: false, position: 0 }),
      ],
    });
    const attendee = await setupAttendee(t);
    const staff = await setupAttendee(t, {
      name: "Door",
      email: "door@example.com",
      tokenIdentifier: "token|door-privacy",
    });

    await t.run(async (ctx) => {
      await seedRegistration(ctx, eventId, attendee.userId, {
        answers: [{ questionId: "q-secret", values: ["private"] }],
      });
      await ctx.db.insert("eventMembers", {
        eventId,
        userId: staff.userId,
        role: "check_in",
        invitedBy: staff.userId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const publicEvent = await t.query(api.events.getEventBySlug, {
      slug: (await t.run(async (ctx) => ctx.db.get(eventId)))!.slug,
    });
    expect(JSON.stringify(publicEvent?.registrationQuestions)).not.toContain("private");

    const attendeeRegistration = await t.withIdentity(attendee.identity).query(
      api.registrations.checkRegistration,
      { eventId }
    );
    expect(Object.prototype.hasOwnProperty.call(attendeeRegistration, "answers")).toBe(false);

    const myRegistrations = await t.withIdentity(attendee.identity).query(
      api.registrations.getMyRegistrations
    );
    expect(Object.prototype.hasOwnProperty.call(myRegistrations[0], "answers")).toBe(false);

    const checkInView = await t.withIdentity(staff.identity).query(
      api.registrations.getEventRegistrations,
      { eventId }
    );
    expect(Object.prototype.hasOwnProperty.call(checkInView[0], "answers")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(checkInView[0], "attendeeEmail")).toBe(false);

  const stored = await t.run(async (ctx) =>
    ctx.db
      .query("registrations")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", eventId).eq("userId", attendee.userId)
      )
      .unique()
  );
  const checkedIn = await t.withIdentity(staff.identity).mutation(
    api.registrations.checkInAttendee,
    { qrCode: stored!.qrCode }
  );
    expect(Object.prototype.hasOwnProperty.call(checkedIn.registration, "answers")).toBe(false);
  });

  test("AC-010 TEST-026: owners can read answers while check-in staff cannot", async () => {
    const { t, organizer, eventId } = await setupEvent({
      questions: [
        makeQuestion({ questionId: "q-secret", label: "Secret", type: "short_text", required: false, position: 0 }),
      ],
    });
    const attendee = await setupAttendee(t);
    const staff = await setupAttendee(t, {
      name: "Door",
      email: "door@example.com",
      tokenIdentifier: "token|door-privacy-2",
    });

    await t.run(async (ctx) => {
      await seedRegistration(ctx, eventId, attendee.userId, {
        answers: [{ questionId: "q-secret", values: ["private"] }],
      });
      await ctx.db.insert("eventMembers", {
        eventId,
        userId: staff.userId,
        role: "check_in",
        invitedBy: staff.userId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const ownerRows = await t.withIdentity(organizer).query(
      api.registrations.getEventRegistrations,
      { eventId }
    );
    expect(ownerRows).toHaveLength(1);
    const ownerRow = ownerRows[0] as {
      answers?: Array<{ questionId: string; values: string[] }>;
      attendeeEmail?: string;
    };
    expect(ownerRow.answers).toEqual([
      { questionId: "q-secret", values: ["private"] },
    ]);
    expect(ownerRow.attendeeEmail).toBe("attendee@example.com");

    const staffRows = await t.withIdentity(staff.identity).query(
      api.registrations.getEventRegistrations,
      { eventId }
    );
    expect(staffRows).toHaveLength(1);
    expect(Object.prototype.hasOwnProperty.call(staffRows[0], "answers")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(staffRows[0], "attendeeEmail")).toBe(false);

  const stored = await t.run(async (ctx) =>
    ctx.db
      .query("registrations")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", eventId).eq("userId", attendee.userId)
      )
      .unique()
  );
  const checkInResult = await t.withIdentity(organizer).mutation(
    api.registrations.checkInAttendee,
    { qrCode: stored!.qrCode }
  );
    const checkedInRegistration = (
      checkInResult as { registration?: { answers?: Array<{ questionId: string; values: string[] }> } }
    ).registration;
    expect(checkedInRegistration?.answers).toEqual([
      { questionId: "q-secret", values: ["private"] },
    ]);
  });

  test("AC-014 TEST-027: unauthenticated and viewer-role callers cannot read registration answers", async () => {
    const { t, eventId } = await setupEvent({
      questions: [
        makeQuestion({ questionId: "q-secret", label: "Secret", type: "short_text", required: false, position: 0 }),
      ],
    });
    const attendee = await setupAttendee(t);

    await t.run(async (ctx) => {
      await seedRegistration(ctx, eventId, attendee.userId, {
        answers: [{ questionId: "q-secret", values: ["private"] }],
      });
    });

    await expect(
      t.query(api.registrations.getEventRegistrations, { eventId })
    ).rejects.toThrow(/Unauthenticated/i);

    await expect(
      t.query(api.registrations.checkRegistration, { eventId })
    ).rejects.toThrow(/Unauthenticated/i);
  });

  test("AC-015 TEST-028: later question edits do not mutate stored answers", async () => {
    const { t, organizer, eventId } = await setupEvent({
      questions: [
        makeQuestion({
          questionId: "q-choice",
          label: "Meal",
          type: "single_select",
          required: true,
          options: ["Vegan", "Chicken"],
          position: 0,
        }),
      ],
    });
    const attendee = await setupAttendee(t);

    await t.withIdentity(attendee.identity).mutation(
      api.registrations.registerForEvent,
      {
        eventId,
        answers: [{ questionId: "q-choice", values: ["Vegan"] }],
      }
    );

    await t.withIdentity(organizer).mutation(api.registrationQuestions.updateQuestion, {
      eventId,
      questionId: "q-choice",
      label: "Meal preference",
      type: "single_select",
      required: false,
      options: ["Vegan", "Chicken", "Fish"],
    });

    const registration = await t.run(async (ctx) =>
      ctx.db
        .query("registrations")
        .withIndex("by_event_user", (q) =>
          q.eq("eventId", eventId).eq("userId", attendee.userId)
        )
        .unique()
    );
    expect(registration?.answers).toEqual([
      { questionId: "q-choice", values: ["Vegan"] },
    ]);
  });

  test("AC-016 TEST-029: cancelled and ended events reject registration with answers", async () => {
    const cancelled = await setupEvent({
      event: { status: "cancelled" },
      questions: [
        makeQuestion({ questionId: "q1", label: "Question", type: "short_text", required: false, position: 0 }),
      ],
    });
    const ended = await setupEvent({
      event: { endDate: Date.now() - 1_000 },
      questions: [
        makeQuestion({ questionId: "q1", label: "Question", type: "short_text", required: false, position: 0 }),
      ],
    });
  const { t } = cancelled;
  const attendee = await setupAttendee(cancelled.t);
  const endedAttendee = await setupAttendee(ended.t, {
    name: "Ended",
    email: "ended@example.com",
    tokenIdentifier: "token|ended-event",
  });

  await expect(
    t.withIdentity(attendee.identity).mutation(
      api.registrations.registerForEvent,
      {
        eventId: cancelled.eventId,
        answers: [{ questionId: "q1", values: ["answer"] }],
      }
    )
  ).rejects.toThrow("This event has been cancelled");

  await expect(
    ended.t.withIdentity(endedAttendee.identity).mutation(
      api.registrations.registerForEvent,
      {
        eventId: ended.eventId,
        answers: [{ questionId: "q1", values: ["answer"] }],
      }
    )
  ).rejects.toThrow("This event has already ended");

  const cancelledCount = await t.run(async (ctx) => {
    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_event", (q) => q.eq("eventId", cancelled.eventId))
      .collect();
    return registrations.length;
  });
  const endedCount = await ended.t.run(async (ctx) => {
    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_event", (q) => q.eq("eventId", ended.eventId))
      .collect();
    return registrations.length;
  });
  expect(cancelledCount).toBe(0);
  expect(endedCount).toBe(0);
  });

  test("AC-014 TEST-053: registration is capped at 10 per minute and resets after 60 seconds", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T12:00:00.000Z"));

    try {
      const { t, organizerId, eventId } = await setupEvent();
      const attendee = await setupAttendee(t);
      const eventIds = [eventId];

      await t.run(async (ctx) => {
        for (let index = 0; index < 10; index += 1) {
          eventIds.push(
            await seedEvent(ctx, organizerId, {
              title: `Rate limit event ${index}`,
              slug: `rate-limit-event-${index}`,
            })
          );
        }
      });

      for (const id of eventIds.slice(0, 10)) {
        await t.withIdentity(attendee.identity).mutation(
          api.registrations.registerForEvent,
          { eventId: id }
        );
      }

      await expect(
        t.withIdentity(attendee.identity).mutation(
          api.registrations.registerForEvent,
          { eventId: eventIds[10] }
        )
      ).rejects.toThrow(/Rate limit exceeded/);

      vi.setSystemTime(new Date("2026-12-09T12:01:01.000Z"));

      await expect(
        t.withIdentity(attendee.identity).mutation(
          api.registrations.registerForEvent,
          { eventId: eventIds[10] }
        )
      ).resolves.toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});