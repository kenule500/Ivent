import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { createConvexTest, identityFor } from "../helpers/convex";
import { seedUser } from "../helpers/seed";

function organizerIdentity(key: string) {
  return identityFor(`token|sponsor-${key}`, "Sponsor Organizer", `${key}@example.com`);
}

async function setup(key: string) {
  const identity = organizerIdentity(key);
  const t = createConvexTest();
  await t.run(async (ctx) => {
    await seedUser(ctx, {
      name: identity.name,
      tokenIdentifier: identity.tokenIdentifier,
      email: identity.email,
    });
  });
  return { t, identity };
}

function eventArgs(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  return {
    title: "Sponsor Summit",
    description: "A description that is comfortably longer than twenty characters.",
    category: "tech",
    tags: ["tech"],
    startDate: now + 86_400_000,
    endDate: now + 90_000_000,
    timezone: "Africa/Lagos",
    locationType: "physical" as const,
    city: "Port Harcourt",
    state: "Rivers",
    country: "Nigeria",
    capacity: 20,
    ticketType: "free" as const,
    hasPro: true,
    ...overrides,
  };
}

describe("AC-007: organizers add sponsors with a name and an optional logo", () => {
  test("AC-007: up to six sponsors are stored, names are trimmed, and the page resolves their logos", async () => {
    const { t, identity } = await setup("max-six");

    const storageId = await t.run((ctx) =>
      ctx.storage.store(new Blob(["logo"], { type: "image/png" }))
    );

    const eventId = await t.withIdentity(identity).mutation(api.events.createEvent,
      eventArgs({
        sponsors: [
          { name: "  Acme  ", logo: storageId as unknown as string },
          { name: "Beta", logo: "https://cdn.example.com/beta.png" },
          { name: "Gamma" },
          { name: "Delta" },
          { name: "Epsilon" },
          { name: "Zeta" },
        ],
      })
    );

    const stored = await t.run((ctx) => ctx.db.get(eventId));
    expect(stored?.sponsors).toHaveLength(6);
    expect(stored?.sponsors?.[0].name).toBe("Acme");
    expect(stored?.sponsors?.[2].logo).toBeUndefined();

    const bySlug = await t.query(api.events.getEventBySlug, { slug: stored!.slug });
    expect(bySlug?.sponsors[0].name).toBe("Acme");
    expect(bySlug?.sponsors[0].logoUrl).toBeTruthy();
    expect(bySlug?.sponsors[1].logoUrl).toBe("https://cdn.example.com/beta.png");
    expect(bySlug?.sponsors[2].logoUrl).toBeUndefined();
  });

  test("AC-007: a seventh sponsor is rejected by the server", async () => {
    const { t, identity } = await setup("seven");

    await expect(
      t.withIdentity(identity).mutation(api.events.createEvent,
        eventArgs({
          sponsors: ["One", "Two", "Three", "Four", "Five", "Six", "Seven"].map((name) => ({ name })),
        })
      )
    ).rejects.toThrow(/at most 6 sponsors/i);
  });

  test("AC-007: a missing name or a name over 60 characters is rejected", async () => {
    const { t, identity } = await setup("names");

    await expect(
      t.withIdentity(identity).mutation(api.events.createEvent,
        eventArgs({ sponsors: [{ name: "   " }] })
      )
    ).rejects.toThrow(/between 1 and 60 characters/i);

    await expect(
      t.withIdentity(identity).mutation(api.events.createEvent,
        eventArgs({ sponsors: [{ name: "x".repeat(61) }] })
      )
    ).rejects.toThrow(/between 1 and 60 characters/i);
  });
});

describe("AC-009: a logo upload failure does not block the event", () => {
  test("AC-009: an event is created with a named sponsor that has no logo", async () => {
    const { t, identity } = await setup("no-logo");

    const eventId = await t.withIdentity(identity).mutation(api.events.createEvent,
      eventArgs({ sponsors: [{ name: "No Logo Co" }] })
    );

    const stored = await t.run((ctx) => ctx.db.get(eventId));
    expect(stored?.sponsors).toEqual([{ name: "No Logo Co" }]);
  });
});

describe("AC-010: deleting an event removes sponsor logos from storage", () => {
  test("AC-010: a storage-backed sponsor logo is deleted with the event", async () => {
    const { t, identity } = await setup("cleanup");

    const storageId = await t.run((ctx) =>
      ctx.storage.store(new Blob(["logo"], { type: "image/png" }))
    );

    const eventId = await t.withIdentity(identity).mutation(api.events.createEvent,
      eventArgs({ sponsors: [{ name: "Acme", logo: storageId as unknown as string }] })
    );

    await t.withIdentity(identity).mutation(api.events.deleteEvent, { eventId });

    expect(await t.run((ctx) => ctx.storage.getUrl(storageId))).toBeNull();
    expect(await t.run((ctx) => ctx.db.get(eventId))).toBeNull();
  });
});