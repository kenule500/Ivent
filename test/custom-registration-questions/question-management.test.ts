import { describe, expect, test } from "vitest";

import { api } from "../../convex/_generated/api";
import { seedRegistration } from "../helpers/seed";
import { makeQuestion, setupAttendee, setupEvent } from "./helpers";

describe("registration question management", () => {
  test("AC-005 TEST-001: an organizer can add a normalized question and it is visible publicly", async () => {
    const { t, organizer, eventId } = await setupEvent();

    const question = await t.withIdentity(organizer).mutation(
      api.registrationQuestions.addQuestion,
      {
        eventId,
        label: "  Company  ",
        helpText: "  Where you work  ",
        type: "short_text",
        required: false,
      }
    );

    expect(question).toMatchObject({
      label: "Company",
      helpText: "Where you work",
      type: "short_text",
      required: false,
      position: 0,
    });
    expect(question.questionId).toEqual(expect.any(String));
    expect(question.questionId.length).toBeGreaterThan(0);

    const list = await t.withIdentity(organizer).query(
      api.registrationQuestions.listForOrganizer,
      { eventId }
    );
    expect(list.active).toHaveLength(1);
    expect(list.archived).toEqual([]);
    expect(list.activeCount).toBe(1);
    expect(list.totalCount).toBe(1);
    expect(list.answeredQuestionIds).toEqual([]);

    const event = await t.run(async (ctx) => ctx.db.get(eventId));
    expect(event?.registrationQuestions).toEqual([question]);

    const publicEvent = await t.query(api.events.getEventBySlug, {
      slug: event!.slug,
    });
    expect(publicEvent?.registrationQuestions).toEqual([
      {
        questionId: question.questionId,
        label: "Company",
        helpText: "Where you work",
        type: "short_text",
        required: false,
        position: 0,
      },
    ]);
  });

  test("AC-005 TEST-002: choice questions persist trimmed, ordered options and public reads omit answers", async () => {
    const { t, organizer, eventId } = await setupEvent();
    const attendee = await setupAttendee(t);

    const question = await t.withIdentity(organizer).mutation(
      api.registrationQuestions.addQuestion,
      {
        eventId,
        label: "Meal choice",
        type: "single_select",
        required: true,
        options: ["  Vegan ", "Chicken"],
      }
    );
    expect(question.options).toEqual(["Vegan", "Chicken"]);

    await t.run(async (ctx) => {
      await seedRegistration(ctx, eventId, attendee.userId, {
        answers: [{ questionId: question.questionId, values: ["Vegan"] }],
      });
    });

    const event = await t.run(async (ctx) => ctx.db.get(eventId));
    const publicEvent = await t.query(api.events.getEventBySlug, {
      slug: event!.slug,
    });

    expect(publicEvent?.registrationQuestions).toEqual([
      {
        questionId: question.questionId,
        label: "Meal choice",
        type: "single_select",
        required: true,
        options: ["Vegan", "Chicken"],
        position: 0,
      },
    ]);
    expect(JSON.stringify(publicEvent?.registrationQuestions)).not.toContain(
      '"answers"'
    );
  });

  test("AC-005 TEST-003: management requires edit_event and authenticated access", async () => {
    const { t, organizer, eventId } = await setupEvent();
    const question = makeQuestion({ questionId: "q-existing", label: "Existing" });
    const outsider = (
      await setupAttendee(t, {
        name: "Outsider",
        email: "outsider@example.com",
        tokenIdentifier: "token|outsider-cq",
      })
    ).identity;

    await t.run(async (ctx) => {
      await ctx.db.patch(eventId, { registrationQuestions: [question] });
    });

    await expect(
      t.mutation(api.registrationQuestions.addQuestion, {
        eventId,
        label: "Anonymous",
        type: "short_text",
        required: false,
      })
    ).rejects.toThrow(/Unauthenticated/i);

    await expect(
      t.withIdentity(outsider).mutation(api.registrationQuestions.addQuestion, {
        eventId,
        label: "Not mine",
        type: "short_text",
        required: false,
      })
    ).rejects.toThrow("Event not found or access denied.");

    await expect(
      t.withIdentity(outsider).mutation(api.registrationQuestions.updateQuestion, {
        eventId,
        questionId: question.questionId,
        label: "Not mine",
        type: "short_text",
        required: false,
      })
    ).rejects.toThrow("Event not found or access denied.");

    await expect(
      t.withIdentity(outsider).mutation(api.registrationQuestions.reorderQuestions, {
        eventId,
        questionIds: [question.questionId],
      })
    ).rejects.toThrow("Event not found or access denied.");

    await expect(
      t.withIdentity(outsider).mutation(api.registrationQuestions.archiveQuestion, {
        eventId,
        questionId: question.questionId,
      })
    ).rejects.toThrow("Event not found or access denied.");

    await expect(
      t.withIdentity(outsider).mutation(api.registrationQuestions.restoreQuestion, {
        eventId,
        questionId: question.questionId,
      })
    ).rejects.toThrow("Event not found or access denied.");

    const unchanged = await t.withIdentity(organizer).query(
      api.registrationQuestions.listForOrganizer,
      { eventId }
    );
    expect(unchanged.active).toEqual([question]);
  });

  test("AC-002 TEST-004: check-in teammates cannot manage registration questions", async () => {
    const { t, eventId } = await setupEvent();
    const checkIn = await setupAttendee(t, {
      name: "Door Staff",
      email: "door@example.com",
      tokenIdentifier: "token|check-in-cq",
    });

    await t.run(async (ctx) => {
      const now = Date.now();
      await ctx.db.insert("eventMembers", {
        eventId,
        userId: checkIn.userId,
        role: "check_in",
        invitedBy: checkIn.userId,
        createdAt: now,
        updatedAt: now,
      });
    });

    await expect(
      t.withIdentity(checkIn.identity).query(
        api.registrationQuestions.listForOrganizer,
        { eventId }
      )
    ).rejects.toThrow("Event not found or access denied.");

    await expect(
      t.withIdentity(checkIn.identity).mutation(
        api.registrationQuestions.addQuestion,
        {
          eventId,
          label: "Door question",
          type: "short_text",
          required: false,
        }
      )
    ).rejects.toThrow("Event not found or access denied.");
  });

  test("AC-003 TEST-005: backend add/update reject invalid labels, options, and duplicate labels", async () => {
    const { t, organizer, eventId } = await setupEvent();

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.addQuestion, {
        eventId,
        label: "   ",
        type: "short_text",
        required: false,
      })
    ).rejects.toThrow(/label is required/i);

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.addQuestion, {
        eventId,
        label: "Meal",
        type: "single_select",
        required: false,
        options: ["Only one"],
      })
    ).rejects.toThrow(/at least 2 options/i);

    const first = await t.withIdentity(organizer).mutation(
      api.registrationQuestions.addQuestion,
      {
        eventId,
        label: "Company",
        type: "short_text",
        required: false,
      }
    );

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.addQuestion, {
        eventId,
        label: "  company ",
        type: "short_text",
        required: false,
      })
    ).rejects.toThrow(/already exists/i);

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.updateQuestion, {
        eventId,
        questionId: first.questionId,
        label: "company",
        type: "short_text",
        required: false,
      })
    ).resolves.toMatchObject({ label: "company" });
  });

  test("AC-004 TEST-006: type is immutable once a registration has answers but other edits are allowed", async () => {
    const { t, organizer, eventId } = await setupEvent({
      questions: [
        makeQuestion({
          questionId: "q-dietary",
          label: "Dietary",
          type: "short_text",
          required: true,
          position: 0,
        }),
      ],
    });
    const attendee = await setupAttendee(t);

    await t.run(async (ctx) => {
      await seedRegistration(ctx, eventId, attendee.userId, {
        answers: [{ questionId: "q-dietary", values: ["Vegan"] }],
      });
    });

    const list = await t.withIdentity(organizer).query(
      api.registrationQuestions.listForOrganizer,
      { eventId }
    );
    expect(list.answeredQuestionIds).toEqual(["q-dietary"]);

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.updateQuestion, {
        eventId,
        questionId: "q-dietary",
        label: "Meal choice",
        type: "single_select",
        required: true,
        options: ["Vegan", "Chicken"],
      })
    ).rejects.toThrow(/type cannot be changed/i);

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.updateQuestion, {
        eventId,
        questionId: "q-dietary",
        label: "Meal preference",
        helpText: "Tell us before the event.",
        type: "short_text",
        required: false,
      })
    ).resolves.toMatchObject({
      questionId: "q-dietary",
      label: "Meal preference",
      helpText: "Tell us before the event.",
      required: false,
    });

    const stored = await t.run(async (ctx) => {
      const event = await ctx.db.get(eventId);
      const registration = await ctx.db
        .query("registrations")
        .withIndex("by_event", (q) => q.eq("eventId", eventId))
        .unique();
      return { event, registration };
    });
    expect(stored.event?.registrationQuestions?.[0]?.type).toBe("short_text");
    expect(stored.registration?.answers).toEqual([
      { questionId: "q-dietary", values: ["Vegan"] },
    ]);
  });

  test("AC-005 TEST-007: archiving is soft, removes the question from public reads, and preserves answers", async () => {
    const { t, organizer, eventId } = await setupEvent({
      questions: [
        makeQuestion({ questionId: "q-keep", label: "Keep", position: 0 }),
        makeQuestion({ questionId: "q-remove", label: "Remove", position: 1 }),
        makeQuestion({
          questionId: "q-already",
          label: "Already archived",
          position: 2,
          archivedAt: 10,
        }),
      ],
    });
    const attendee = await setupAttendee(t);

    await t.run(async (ctx) => {
      await seedRegistration(ctx, eventId, attendee.userId, {
        answers: [{ questionId: "q-remove", values: ["Keep my answer"] }],
      });
    });

    const archived = await t.withIdentity(organizer).mutation(
      api.registrationQuestions.archiveQuestion,
      { eventId, questionId: "q-remove" }
    );
    expect(archived.archivedAt).toEqual(expect.any(Number));

    const list = await t.withIdentity(organizer).query(
      api.registrationQuestions.listForOrganizer,
      { eventId }
    );
    expect(list.active.map((question) => question.questionId)).toEqual(["q-keep"]);
    expect(list.active[0]?.position).toBe(0);
    expect(list.archived.map((question) => question.questionId)).toEqual([
      "q-already",
      "q-remove",
    ]);
    expect(list.answeredQuestionIds).toEqual(["q-remove"]);

    const event = await t.run(async (ctx) => ctx.db.get(eventId));
    const publicEvent = await t.query(api.events.getEventBySlug, {
      slug: event!.slug,
    });
    expect(publicEvent?.registrationQuestions?.map((question) => question.questionId)).toEqual([
      "q-keep",
    ]);

    const registration = await t.run(async (ctx) =>
      ctx.db
        .query("registrations")
        .withIndex("by_event", (q) => q.eq("eventId", eventId))
        .unique()
    );
    expect(registration?.answers).toEqual([
      { questionId: "q-remove", values: ["Keep my answer"] },
    ]);

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.archiveQuestion, {
        eventId,
        questionId: "q-remove",
      })
    ).rejects.toThrow("Question is already archived");

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.updateQuestion, {
        eventId,
        questionId: "q-remove",
        label: "Renamed",
        type: "short_text",
        required: false,
      })
    ).rejects.toThrow("Restore this question before editing it.");

    const audits = await t.run(async (ctx) =>
      ctx.db.query("auditLogs").collect()
    );
    const audit = audits.find(
      (entry) => entry.action === "event.questions_updated"
    );
    expect(audit?.metadata).toMatchObject({
      operation: "archive",
      questionId: "q-remove",
    });
    expect(JSON.stringify(audit?.metadata)).not.toContain("Keep my answer");
  });

  test("AC-016 TEST-008: restoring appends the question at the end of the active order", async () => {
    const { t, organizer, eventId } = await setupEvent({
      questions: [
        makeQuestion({ questionId: "q-first", label: "First", position: 0 }),
        makeQuestion({ questionId: "q-second", label: "Second", position: 1 }),
        makeQuestion({
          questionId: "q-old",
          label: "Old",
          position: 2,
          archivedAt: 5,
        }),
      ],
    });

    const restored = await t.withIdentity(organizer).mutation(
      api.registrationQuestions.restoreQuestion,
      { eventId, questionId: "q-old" }
    );
    expect(restored.position).toBe(2);
    expect(restored.archivedAt).toBeUndefined();

    const list = await t.withIdentity(organizer).query(
      api.registrationQuestions.listForOrganizer,
      { eventId }
    );
    expect(list.active.map((question) => question.label)).toEqual([
      "First",
      "Second",
      "Old",
    ]);
    expect(list.archived).toEqual([]);
  });

  test("AC-005 TEST-009: active and total question caps are enforced without writing", async () => {
    const activeQuestions = Array.from({ length: 10 }, (_, index) =>
      makeQuestion({
        questionId: `q-active-${index}`,
        label: `Active ${index}`,
        position: index,
      })
    );
    const activeLimit = await setupEvent({ questions: activeQuestions });

    await expect(
      activeLimit.t.withIdentity(activeLimit.organizer).mutation(
        api.registrationQuestions.addQuestion,
        {
          eventId: activeLimit.eventId,
          label: "One too many",
          type: "short_text",
          required: false,
        }
      )
    ).rejects.toThrow(/maximum of 10 active questions/i);

    const totalQuestions = [
      ...Array.from({ length: 5 }, (_, index) =>
        makeQuestion({
          questionId: `q-total-${index}`,
          label: `Total ${index}`,
          position: index,
        })
      ),
      ...Array.from({ length: 45 }, (_, index) =>
        makeQuestion({
          questionId: `q-archived-${index}`,
          label: `Archived ${index}`,
          position: 5 + index,
          archivedAt: index + 1,
        })
      ),
    ];
    const totalLimit = await setupEvent({ questions: totalQuestions });

    await expect(
      totalLimit.t.withIdentity(totalLimit.organizer).mutation(
        api.registrationQuestions.addQuestion,
        {
          eventId: totalLimit.eventId,
          label: "One too many",
          type: "short_text",
          required: false,
        }
      )
    ).rejects.toThrow(/maximum of 50 questions/i);

    const cappedRestore = await setupEvent({
      questions: [
        ...activeQuestions,
        makeQuestion({
          questionId: "q-archived-restore",
          label: "Archived",
          position: 10,
          archivedAt: 1,
        }),
      ],
    });

    await expect(
      cappedRestore.t.withIdentity(cappedRestore.organizer).mutation(
        api.registrationQuestions.restoreQuestion,
        { eventId: cappedRestore.eventId, questionId: "q-archived-restore" }
      )
    ).rejects.toThrow(/Archive another question first/i);
  });

  test("AC-001 TEST-010: reordering requires the exact active set and updates positions", async () => {
    const { t, organizer, eventId } = await setupEvent({
      questions: [
        makeQuestion({ questionId: "q-a", label: "A", position: 0 }),
        makeQuestion({ questionId: "q-b", label: "B", position: 1 }),
        makeQuestion({ questionId: "q-c", label: "C", position: 2 }),
        makeQuestion({
          questionId: "q-archived",
          label: "Archived",
          position: 3,
          archivedAt: 2,
        }),
      ],
    });

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.reorderQuestions, {
        eventId,
        questionIds: ["q-a", "q-b"],
      })
    ).rejects.toThrow(/every active question/i);

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.reorderQuestions, {
        eventId,
        questionIds: ["q-a", "q-a", "q-c"],
      })
    ).rejects.toThrow(/duplicate question/i);

    await expect(
      t.withIdentity(organizer).mutation(api.registrationQuestions.reorderQuestions, {
        eventId,
        questionIds: ["q-a", "q-b", "q-archived"],
      })
    ).rejects.toThrow(/unknown question/i);

    const result = await t.withIdentity(organizer).mutation(
      api.registrationQuestions.reorderQuestions,
      { eventId, questionIds: ["q-c", "q-a", "q-b"] }
    );
    expect(result.questionIds).toEqual(["q-c", "q-a", "q-b"]);

    const list = await t.withIdentity(organizer).query(
      api.registrationQuestions.listForOrganizer,
      { eventId }
    );
    expect(list.active.map((question) => question.label)).toEqual(["C", "A", "B"]);
    expect(list.active.map((question) => question.position)).toEqual([0, 1, 2]);
    expect(list.archived[0]?.position).toBe(3);
  });

  test("AC-016 TEST-011: cancelled and ended events block every question write", async () => {
    const cancelled = await setupEvent({
      event: { status: "cancelled" },
      questions: [makeQuestion({ questionId: "q1", label: "Question", position: 0 })],
    });

    for (const run of [
      () =>
        cancelled.t.withIdentity(cancelled.organizer).mutation(
          api.registrationQuestions.addQuestion,
          {
            eventId: cancelled.eventId,
            label: "New",
            type: "short_text",
            required: false,
          }
        ),
      () =>
        cancelled.t.withIdentity(cancelled.organizer).mutation(
          api.registrationQuestions.updateQuestion,
          {
            eventId: cancelled.eventId,
            questionId: "q1",
            label: "Renamed",
            type: "short_text",
            required: false,
          }
        ),
      () =>
        cancelled.t.withIdentity(cancelled.organizer).mutation(
          api.registrationQuestions.reorderQuestions,
          { eventId: cancelled.eventId, questionIds: ["q1"] }
        ),
      () =>
        cancelled.t.withIdentity(cancelled.organizer).mutation(
          api.registrationQuestions.archiveQuestion,
          { eventId: cancelled.eventId, questionId: "q1" }
        ),
    ]) {
      await expect(run()).rejects.toThrow("This event has been cancelled");
    }

    const cancelledList = await cancelled.t.withIdentity(cancelled.organizer).query(
      api.registrationQuestions.listForOrganizer,
      { eventId: cancelled.eventId }
    );
    expect(cancelledList.active.map((question) => question.label)).toEqual([
      "Question",
    ]);

    const ended = await setupEvent({
      event: { endDate: Date.now() - 1_000 },
    });
    await expect(
      ended.t.withIdentity(ended.organizer).mutation(
        api.registrationQuestions.addQuestion,
        {
          eventId: ended.eventId,
          label: "After the end",
          type: "short_text",
          required: false,
        }
      )
    ).rejects.toThrow("This event has already ended");
  });
});

