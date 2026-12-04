import { describe, expect, test } from "vitest";

import { api } from "../../convex/_generated/api";
import { MAX_EXPORT_ROWS, buildCsvExport } from "../../lib/csv";
import { seedEvent, seedRegistration } from "../helpers/seed";
import { makeQuestion, setupAttendee, setupEvent } from "./helpers";

describe("custom question CSV exports", () => {
  test("AC-012 TEST-030: registration CSV appends active-first question columns and exports archived values", async () => {
    const { t, organizer, eventId } = await setupEvent({
      organizerRole: "admin",
      questions: [
        makeQuestion({
          questionId: "q-role",
          label: "Role",
          type: "short_text",
          position: 0,
        }),
        makeQuestion({
          questionId: "q-company",
          label: "Company",
          type: "single_select",
          options: ["Acme", "Other"],
          position: 1,
        }),
        makeQuestion({
          questionId: "q-topics",
          label: "Topics",
          type: "checkbox",
          options: ["React", "Convex"],
          position: 2,
        }),
        makeQuestion({
          questionId: "q-old",
          label: "Archived note",
          type: "short_text",
          position: 3,
          archivedAt: 1,
        }),
      ],
    });
    const attendee = await setupAttendee(t);

    await t.run(async (ctx) => {
      await seedRegistration(ctx, eventId, attendee.userId, {
        answers: [
          { questionId: "q-role", values: ["Engineer"] },
          { questionId: "q-company", values: ["Acme"] },
          { questionId: "q-topics", values: ["Convex", "React"] },
          { questionId: "q-old", values: [""] },
        ],
      });
    });

    const result = await t.withIdentity(organizer).mutation(api.exports.generate, {
      module: "registrations",
      eventId,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);

    const [header, firstRow] = result.csv.split("\r\n");
    expect(header).toContain('"Attendee"');
    expect(header).toContain('"Checked in at"');
    expect(header.indexOf('"Attendee"')).toBeLessThan(header.indexOf('"Role"'));
    expect(header.endsWith('"Role","Company","Topics","Archived note"')).toBe(true);
    expect(firstRow?.endsWith('"Engineer","Acme","Convex; React",""')).toBe(true);
    expect(result.rowCount).toBe(1);
  });

  test("AC-012 TEST-031: duplicate question headers across events are disambiguated with event titles", async () => {
    const { t, organizer, organizerId, eventId } = await setupEvent({
      organizerRole: "admin",
      event: { title: "Alpha" },
      questions: [
        makeQuestion({
          questionId: "q-company",
          label: "Company",
          type: "short_text",
          position: 0,
        }),
      ],
    });
    const first = await setupAttendee(t, {
      name: "First",
      email: "first@example.com",
      tokenIdentifier: "token|first-export",
    });
    await t.run(async (ctx) => {
      await seedRegistration(ctx, eventId, first.userId, {
        answers: [{ questionId: "q-company", values: ["Alpha Inc"] }],
        registeredAt: 100,
      });
    });

    const second = await setupAttendee(t, {
      name: "Second",
      email: "second@example.com",
      tokenIdentifier: "token|second-export",
    });
    const secondEventId = await t.run(async (ctx) => {
      return seedEvent(ctx, organizerId, {
        title: "Beta",
        registrationQuestions: [
          makeQuestion({
            questionId: "q-company-b",
            label: "Company",
            type: "short_text",
            position: 0,
          }),
        ],
      });
    });
    await t.run(async (ctx) => {
      await seedRegistration(ctx, secondEventId, second.userId, {
        answers: [{ questionId: "q-company-b", values: ["Beta Inc"] }],
        registeredAt: 200,
      });
    });

    const result = await t.withIdentity(organizer).mutation(api.exports.generate, {
      module: "registrations",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);

    const header = result.csv.split("\r\n")[0] ?? "";
    expect(header).toContain('"Company"');
    expect(header).toContain('"Company (Alpha)"');
    expect(result.csv).toContain('"Alpha Inc"');
    expect(result.csv).toContain('"Beta Inc"');
  });

  test("AC-013 TEST-032: question labels and answer values are quoted and formula-neutralized", async () => {
    const { t, organizer, eventId } = await setupEvent({
      organizerRole: "admin",
      questions: [
        makeQuestion({
          questionId: "q-formula",
          label: '=Label, "quoted"',
          type: "short_text",
          position: 0,
        }),
        makeQuestion({
          questionId: "q-checkbox",
          label: "Dangerous choices",
          type: "checkbox",
          options: ["=1+1", "Safe"],
          position: 1,
        }),
      ],
    });
    const attendee = await setupAttendee(t);

    await t.run(async (ctx) => {
      await seedRegistration(ctx, eventId, attendee.userId, {
        answers: [
          { questionId: "q-formula", values: ["=SUM(A1:A2)"] },
          { questionId: "q-checkbox", values: ["=1+1", "Safe"] },
        ],
      });
    });

    const result = await t.withIdentity(organizer).mutation(api.exports.generate, {
      module: "registrations",
      eventId,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);

    const [header, firstRow] = result.csv.split("\r\n");
    expect(header).toContain('"\t=Label, ""quoted"""');
    expect(firstRow).toContain('"\t=SUM(A1:A2)"');
    expect(firstRow).toContain('"\t=1+1; Safe"');
    expect(result.csv.split("\r\n")).toHaveLength(3);
  });

  test("AC-014 TEST-033: admin exports reject unauthorized callers, remain rate-limited, and enforce the row cap", async () => {
    const { t, organizer, eventId } = await setupEvent();

    await expect(
      t.mutation(api.exports.generate, { module: "registrations" })
    ).rejects.toThrow(/Unauthenticated/i);

    await expect(
      t.withIdentity(organizer).mutation(api.exports.generate, {
        module: "registrations",
        eventId,
      })
    ).rejects.toThrow("Admin access required");

    const adminEvents = await setupEvent({ organizerRole: "admin" });
    const rateLimited = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      rateLimited.push(
        await adminEvents.t.withIdentity(adminEvents.organizer).mutation(
          api.exports.generate,
          { module: "registrations" }
        )
      );
    }
    expect(rateLimited.at(-1)).toMatchObject({
      ok: false,
      reason: "rate_limited",
    });

    expect(MAX_EXPORT_ROWS).toBe(10_000);
    const overCap = buildCsvExport({
      module: "registrations",
      rows: Array.from({ length: 10_001 }, (_, index) => ({ index })),
      columns: [{ key: "index", header: "Index", value: (row) => row.index }],
      dateStamp: "2026-01-01",
    });
    expect(overCap).toEqual({
      ok: false,
      reason: "too_many_rows",
      rowCount: 10_001,
      cap: 10_000,
    });
  });

  test("AC-015 TEST-034: exports use current labels while keeping the original stored answer text", async () => {
    const { t, organizer, eventId } = await setupEvent({
      organizerRole: "admin",
      questions: [
        makeQuestion({
          questionId: "q-company",
          label: "Company",
          type: "single_select",
          options: ["Acme", "Other"],
          position: 0,
        }),
      ],
    });
    const attendee = await setupAttendee(t);

    await t.run(async (ctx) => {
      await seedRegistration(ctx, eventId, attendee.userId, {
        answers: [{ questionId: "q-company", values: ["Acme"] }],
      });
    });

    await t.withIdentity(organizer).mutation(api.registrationQuestions.updateQuestion, {
      eventId,
      questionId: "q-company",
      label: "Employer",
      type: "single_select",
      required: false,
      options: ["Acme", "Other", "New Co"],
    });

    const result = await t.withIdentity(organizer).mutation(api.exports.generate, {
      module: "registrations",
      eventId,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.message);

    const [header, firstRow] = result.csv.split("\r\n");
    expect(header).toContain('"Employer"');
    expect(header).not.toContain('"Company"');
    expect(firstRow?.endsWith('"Acme"')).toBe(true);
  });
});

