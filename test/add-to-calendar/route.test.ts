import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ fetchQuery: vi.fn() }));

vi.mock("convex/nextjs", () => ({ fetchQuery: mocks.fetchQuery }));
vi.mock("@/convex/_generated/api", () => ({
  api: { events: { getEventBySlug: "events.getEventBySlug" } },
}));

import { GET } from "@/app/api/events/[slug]/calendar.ics/route";

const event = {
  _id: "evt_1",
  _creationTime: 0,
  slug: "lagos-tech-summit",
  title: "Lagos Tech Summit, 2026",
  description: "A day of talks.",
  startDate: Date.UTC(2026, 5, 1, 8, 0, 0),
  endDate: Date.UTC(2026, 5, 1, 11, 30, 0),
  timezone: "Africa/Lagos",
  locationType: "physical" as const,
  venue: "Landmark Centre",
  address: "Water Corporation Rd",
  city: "Lagos",
  state: "Lagos",
  country: "Nigeria",
};

function request(slug: string) {
  return new Request(`http://localhost/api/events/${slug}/calendar.ics`);
}

function context(slug: string) {
  return { params: Promise.resolve({ slug }) };
}

beforeEach(() => {
  mocks.fetchQuery.mockReset();
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://convex.example");
});

describe("AC-001: the public route serves an ICS attachment", () => {
  test("TEST-001 AC-001: 200 with calendar content type, filename, and cache header", async () => {
    mocks.fetchQuery.mockResolvedValue(event);
    const response = await GET(request(event.slug), context(event.slug));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="lagos-tech-summit.ics"'
    );
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");

    const body = await response.text();
    expect(body).toContain("BEGIN:VEVENT");
    expect(body).toContain("DTSTART:20260601T080000Z");
    expect(body).toContain("LOCATION:Landmark Centre\\, Water Corporation Rd");
  });

  test("TEST-011 AC-009: an unknown slug is 404, not another event", async () => {
    mocks.fetchQuery.mockResolvedValue(null);
    const response = await GET(request("does-not-exist"), context("does-not-exist"));

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("BEGIN:VCALENDAR");
  });

  test("TEST-011 AC-009: a past event still downloads", async () => {
    mocks.fetchQuery.mockResolvedValue({
      ...event,
      startDate: Date.UTC(2020, 0, 1, 10),
      endDate: Date.UTC(2020, 0, 1, 12),
    });
    const response = await GET(request(event.slug), context(event.slug));

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("DTSTART:20200101T100000Z");
  });

  test("TEST-012 AC-010: the route takes no credentials and returns no attendee data", async () => {
    mocks.fetchQuery.mockResolvedValue(event);
    const response = await GET(request(event.slug), context(event.slug));
    const body = await response.text();

    expect(response.headers.get("set-cookie")).toBeNull();
    expect(body).not.toMatch(/attendee|@example\.com|qr/i);
  });
});

describe("route availability", () => {
  test("TEST-011 a backend outage is 503, not a misleading 404", async () => {
    mocks.fetchQuery.mockRejectedValue(new Error("down"));
    const response = await GET(request(event.slug), context(event.slug));
    expect(response.status).toBe(503);
  });

  test("TEST-011 a missing Convex URL is 503", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "");
    const response = await GET(request(event.slug), context(event.slug));
    expect(response.status).toBe(503);
    expect(mocks.fetchQuery).not.toHaveBeenCalled();
  });
});
