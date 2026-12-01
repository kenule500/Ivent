import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { createConvexTest, identityFor } from "../helpers/convex";
import { seedUser } from "../helpers/seed";

const identity = identityFor("token|organizer", "Organizer", "organizer@example.com");

function eventArgs(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  return {
    title: "Global Test Event",
    description: "A description that is comfortably longer than twenty characters.",
    category: "tech",
    tags: ["tech"],
    startDate: now + 86_400_000,
    endDate: now + 90_000_000,
    timezone: "Europe/Berlin",
    locationType: "physical" as const,
    city: "Berlin",
    state: "Berlin",
    country: "Germany",
    capacity: 20,
    ticketType: "free" as const,
    ...overrides,
  };
}

async function setup() {
  const t = createConvexTest();
  await t.run(async (ctx) => {
    await seedUser(ctx, {
      name: identity.name,
      tokenIdentifier: identity.tokenIdentifier,
      email: identity.email,
    });
  });
  return t;
}

describe("FR-009, AC-009: createEvent validates currency and country", () => {
  test("stores a normalised currency and the canonical country name", async () => {
    const t = await setup();

    const id = await t
      .withIdentity(identity)
      .mutation(api.events.createEvent, eventArgs({ currency: "eur" }));

    const stored = await t.run((ctx) => ctx.db.get(id));
    expect(stored?.currency).toBe("EUR");
    expect(stored?.country).toBe("Germany");
    expect(stored?.city).toBe("Berlin");
  });

  test("falls back to the platform default when no currency is sent", async () => {
    const t = await setup();

    const id = await t.withIdentity(identity).mutation(api.events.createEvent, eventArgs());

    const stored = await t.run((ctx) => ctx.db.get(id));
    expect(stored?.currency).toBe("USD");
  });

  test("rejects an unknown currency and writes nothing", async () => {
    const t = await setup();

    await expect(
      t.withIdentity(identity).mutation(api.events.createEvent, eventArgs({ currency: "ZZZ" }))
    ).rejects.toThrow(/supported currency/i);

    const count = await t.run((ctx) => ctx.db.query("events").collect());
    expect(count).toHaveLength(0);
  });

  test("rejects an unknown country and writes nothing", async () => {
    const t = await setup();

    await expect(
      t
        .withIdentity(identity)
        .mutation(api.events.createEvent, eventArgs({ country: "Atlantis" }))
    ).rejects.toThrow(/country from the list/i);

    const count = await t.run((ctx) => ctx.db.query("events").collect());
    expect(count).toHaveLength(0);
  });

  test("rejects a physical event without a city", async () => {
    const t = await setup();

    await expect(
      t.withIdentity(identity).mutation(api.events.createEvent, eventArgs({ city: "  " }))
    ).rejects.toThrow(/city and a country/i);
  });

  test("an online event needs no location and keeps the chosen currency", async () => {
    const t = await setup();

    const id = await t.withIdentity(identity).mutation(
      api.events.createEvent,
      eventArgs({
        locationType: "online",
        city: undefined,
        state: undefined,
        country: undefined,
        currency: "jpy",
      })
    );

    const stored = await t.run((ctx) => ctx.db.get(id));
    expect(stored?.city).toBeUndefined();
    expect(stored?.country).toBeUndefined();
    expect(stored?.currency).toBe("JPY");
  });
});
