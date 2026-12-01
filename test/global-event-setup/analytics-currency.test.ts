import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { createConvexTest, identityFor } from "../helpers/convex";
import { seedEvent, seedRegistration, seedUser } from "../helpers/seed";

const adminIdentity = identityFor("token|admin", "Admin", "admin@example.com");
const DAY = 24 * 60 * 60 * 1000;

async function setup() {
  const t = createConvexTest();
  const now = Date.now();
  const adminId = await t.run(async (ctx) =>
    seedUser(ctx, {
      name: "Admin",
      tokenIdentifier: adminIdentity.tokenIdentifier,
      email: adminIdentity.email,
      role: "admin",
      createdAt: now - 120 * DAY,
    })
  );
  return { t, now, adminId };
}

describe("AC-006: analytics never add currencies together", () => {
  test("two currencies produce two buckets and no combined total", async () => {
    const { t, now, adminId } = await setup();

    await t.run(async (ctx) => {
      const attendee = await seedUser(ctx, {
        name: "Attendee",
        tokenIdentifier: "token|attendee",
        email: "attendee@example.com",
        createdAt: now - DAY,
      });
      const usd = await seedEvent(ctx, adminId, {
        title: "USD event",
        currency: "USD",
        ticketType: "paid",
        ticketPrice: 100,
        startDate: now - DAY,
        createdAt: now - DAY,
      });
      const eur = await seedEvent(ctx, adminId, {
        title: "EUR event",
        currency: "EUR",
        ticketType: "paid",
        ticketPrice: 50,
        startDate: now - DAY,
        createdAt: now - DAY,
      });
      await seedRegistration(ctx, usd, attendee, { registeredAt: now - DAY });
      await seedRegistration(ctx, eur, attendee, { registeredAt: now - DAY });
    });

    const summary = await t.withIdentity(adminIdentity).query(api.analytics.getSummary, {
      filters: { start: now - 7 * DAY, end: now },
    });

    expect(summary.current.revenueMixed).toBe(true);
    expect(summary.current.revenue).toBe(0);
    expect(summary.current.revenueCurrency).toBeNull();
    expect(summary.current.revenueByCurrency).toEqual([
      { currency: "EUR", amount: 50 },
      { currency: "USD", amount: 100 },
    ]);
  });

  test("a single currency keeps its figure and reports the code", async () => {
    const { t, now, adminId } = await setup();

    await t.run(async (ctx) => {
      const attendee = await seedUser(ctx, {
        name: "Attendee",
        tokenIdentifier: "token|attendee",
        email: "attendee@example.com",
        createdAt: now - DAY,
      });
      const event = await seedEvent(ctx, adminId, {
        title: "JPY event",
        currency: "JPY",
        ticketType: "paid",
        ticketPrice: 1200,
        startDate: now - DAY,
        createdAt: now - DAY,
      });
      await seedRegistration(ctx, event, attendee, { registeredAt: now - DAY });
    });

    const summary = await t.withIdentity(adminIdentity).query(api.analytics.getSummary, {
      filters: { start: now - 7 * DAY, end: now },
    });

    expect(summary.current.revenueMixed).toBe(false);
    expect(summary.current.revenue).toBe(1200);
    expect(summary.current.revenueCurrency).toBe("JPY");
    expect(summary.current.revenueByCurrency).toEqual([{ currency: "JPY", amount: 1200 }]);
  });

  test("the time series lists the currencies it covers", async () => {
    const { t, now, adminId } = await setup();

    await t.run(async (ctx) => {
      await seedEvent(ctx, adminId, {
        title: "USD event",
        currency: "USD",
        ticketType: "paid",
        ticketPrice: 10,
        startDate: now - DAY,
        createdAt: now - DAY,
      });
      await seedEvent(ctx, adminId, {
        title: "GBP event",
        currency: "GBP",
        ticketType: "paid",
        ticketPrice: 10,
        startDate: now - DAY,
        createdAt: now - DAY,
      });
    });

    const series = await t.withIdentity(adminIdentity).query(api.analytics.getTimeSeries, {
      filters: { start: now - 7 * DAY, end: now },
    });

    expect(series.revenueCurrencies).toEqual(["GBP", "USD"]);
  });
});
