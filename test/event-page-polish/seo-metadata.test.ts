import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  event: null as Record<string, unknown> | null,
  failure: null as Error | null,
  calls: [] as string[],
}));

vi.mock("convex/nextjs", () => ({
  fetchQuery: async (_ref: unknown, args: { slug: string }) => {
    mocks.calls.push(args.slug);
    if (mocks.failure) throw mocks.failure;
    return mocks.event;
  },
}));

vi.mock("@/convex/_generated/api", () => ({
  api: { events: { getEventBySlug: { __apiName: "events.getEventBySlug" } } },
}));

// The root layout is imported only for its metadata contract; its providers are
// never rendered here, so they are stubbed to keep the import side-effect free.
vi.mock("@clerk/nextjs", () => ({ ClerkProvider: () => null }));
vi.mock("@clerk/themes", () => ({ dark: {} }));
vi.mock("@/components/theme-provider", () => ({ ThemeProvider: () => null }));
vi.mock("@/app/ConvexClientProvider", () => ({ ConvexClientProvider: () => null }));
vi.mock("@/components/ui/sonner", () => ({ Toaster: () => null }));
vi.mock("@/components/AdminAwareLayout", () => ({ default: () => null }));
vi.mock("@/components/a11y/live-region", () => ({ LiveRegionProvider: () => null }));

import EventLayout, { generateMetadata } from "@/app/(public)/events/[slug]/layout";
import { metadata as rootMetadata } from "@/app/layout";
import {
  SITE_NAME,
  buildEventMetadata,
  eventSummary,
  serializeJsonLd,
  type SeoEvent,
} from "@/lib/event-seo";

const START = Date.UTC(2026, 10, 29, 10, 0, 0);
const END = Date.UTC(2026, 10, 29, 14, 0, 0);

const LONG_DESCRIPTION =
  "A full day of talks about building products in Lagos, with workshops, panels, " +
  "and a demo hall for the local developer community. ".repeat(4);

function makeEvent(overrides: Partial<SeoEvent> = {}): SeoEvent {
  return {
    title: "Lagos Tech Summit",
    description:
      "A full day of talks about building products in Lagos, with workshops and panels.",
    slug: "lagos-tech-summit",
    startDate: START,
    endDate: END,
    timezone: "Africa/Lagos",
    category: "tech",
    locationType: "physical",
    venue: "Landmark Centre",
    address: "12 Adeola Odeku Street",
    city: "Lagos",
    state: "Lagos",
    country: "Nigeria",
    capacity: 120,
    registrationCount: 40,
    ticketType: "free",
    organizerName: "Ada Organizer",
    coverImageUrl: "https://cdn.example.com/cover.jpg",
    themeColor: "#0f766e",
    sponsors: [{ name: "Acme", logoUrl: "https://cdn.example.com/acme.png" }],
    ...overrides,
  };
}

function route(slug: string) {
  return { params: Promise.resolve({ slug }) };
}

type ElementNode = { type: unknown; props: Record<string, unknown> };

function collectElements(node: unknown, out: ElementNode[] = []): ElementNode[] {
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, out);
    return out;
  }

  if (node && typeof node === "object" && "props" in (node as ElementNode)) {
    const element = node as ElementNode;
    out.push(element);
    collectElements(element.props?.children, out);
  }

  return out;
}

beforeEach(() => {
  mocks.event = makeEvent();
  mocks.failure = null;
  mocks.calls = [];
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://example.convex.cloud");
  vi.stubEnv("SITE_URL", "https://ivent.example/");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("AC-001: the served head describes this event", () => {
  test("AC-001: the title composes as \"<event> | Ivent\" and the canonical URL is self-referencing", async () => {
    const metadata = await generateMetadata(route("lagos-tech-summit"));

    expect(metadata.title).toBe("Lagos Tech Summit");

    const template = (rootMetadata.title as { template?: string } | undefined)?.template;
    expect(template).toBe(`%s | ${SITE_NAME}`);
    expect(template?.replace("%s", String(metadata.title))).toBe("Lagos Tech Summit | Ivent");

    expect(String(metadata.alternates?.canonical)).toBe(
      "https://ivent.example/events/lagos-tech-summit"
    );
  });

  test("AC-001: the description is derived from the event and capped near 160 characters", async () => {
    mocks.event = makeEvent({ description: LONG_DESCRIPTION });

    const metadata = await generateMetadata(route("lagos-tech-summit"));
    const description = String(metadata.description);

    expect(LONG_DESCRIPTION.length).toBeGreaterThan(160);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description.endsWith("…")).toBe(true);
    expect(description).not.toMatch(/\s{2,}/);
    expect(description.startsWith("A full day of talks about building products")).toBe(true);
  });

  test("AC-001: the site origin comes from SITE_URL and tolerates a trailing slash", async () => {
    const metadata = await generateMetadata(route("lagos-tech-summit"));

    expect(String(metadata.alternates?.canonical)).not.toContain("//events");
    expect(String(metadata.alternates?.canonical)).toMatch(/^https:\/\/ivent\.example\/events\//);
  });
});

describe("AC-002: Open Graph and Twitter cards", () => {
  test("AC-002: og/twitter fields point at the generated image with explicit width, height and alt", async () => {
    const metadata = await generateMetadata(route("lagos-tech-summit"));

    const og = metadata.openGraph as {
      type?: string;
      url?: string;
      title?: string;
      description?: string;
      images?: Array<{ url: string; width: number; height: number; alt: string }>;
    };
    const twitter = metadata.twitter as { card?: string; images?: string[]; title?: string };

    expect(og.type).toBe("website");
    expect(og.url).toBe("https://ivent.example/events/lagos-tech-summit");
    expect(og.title).toBe("Lagos Tech Summit");
    expect(og.images).toEqual([
      {
        url: "https://ivent.example/events/lagos-tech-summit/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Lagos Tech Summit",
      },
    ]);
    expect(twitter.card).toBe("summary_large_image");
    expect(twitter.images).toEqual([
      "https://ivent.example/events/lagos-tech-summit/opengraph-image",
    ]);
  });

  test("AC-002: the image URL is absolute and matches the route the segment serves", async () => {
    const metadata = buildEventMetadata(makeEvent(), "lagos-tech-summit");
    const image = (metadata.openGraph as { images: Array<{ url: string }> }).images[0].url;

    expect(image).toBe("https://ivent.example/events/lagos-tech-summit/opengraph-image");
    expect(new URL(image).origin).toBe("https://ivent.example");
  });
});

describe("AC-005: an unknown slug", () => {
  test("AC-005: metadata is a noindex not-found shell and leaks no other event", async () => {
    mocks.event = null;

    const metadata = await generateMetadata(route("does-not-exist"));

    expect(metadata.title).toBe("Event not found");
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toBeUndefined();
    expect(metadata.openGraph).toBeUndefined();

    const serialised = JSON.stringify(metadata);
    expect(serialised).not.toContain("Lagos Tech Summit");
    expect(serialised).not.toContain("Lagos");
    expect(mocks.calls).toEqual(["does-not-exist"]);
  });
});

describe("AC-006: structured data", () => {
  test("AC-006: a single ld+json block describes the event with the required schema.org fields", async () => {
    const tree = await EventLayout({
      children: createElement("p", null, "page content"),
      ...route("lagos-tech-summit"),
    });

    const scripts = collectElements(tree).filter((element) => element.type === "script");
    expect(scripts).toHaveLength(1);

    const html = String(
      (scripts[0].props.dangerouslySetInnerHTML as { __html: string } | undefined)?.__html
    );
    const data = JSON.parse(html) as Record<string, unknown>;

    expect(data["@context"]).toBe("https://schema.org");
    expect(data["@type"]).toBe("Event");
    expect(data.name).toBe("Lagos Tech Summit");
    expect(data.startDate).toBe(new Date(START).toISOString());
    expect(data.endDate).toBe(new Date(END).toISOString());
    expect(data.eventStatus).toBe("https://schema.org/EventScheduled");
    expect(data.location).toMatchObject({
      "@type": "Place",
      address: { addressLocality: "Lagos", addressCountry: "Nigeria" },
    });
    expect(data.organizer).toEqual({ "@type": "Organization", name: "Ada Organizer" });

    // Public fields only: no attendee list, revenue, or contact details.
    expect(Object.keys(data).sort()).toEqual(
      [
        "@context",
        "@type",
        "name",
        "description",
        "startDate",
        "endDate",
        "eventStatus",
        "eventAttendanceMode",
        "location",
        "image",
        "url",
        "organizer",
        "offers",
      ].sort()
    );
  });

  test("AC-006: event text cannot close the script tag", () => {
    const hostile = makeEvent({
      title: "Talks </script><script>alert(1)</script>",
      description: "Tom & Jerry <b>bold</b>",
    });

    const html = serializeJsonLd(hostile);

    expect(html).not.toContain("</script>");
    expect(html).not.toContain("<b>");
    expect(html).toContain("\\u003c/script");
    expect(html).toContain("\\u0026");
    expect(JSON.parse(html).title).toBe(hostile.title);
  });

  test("AC-006: an online event is described as a VirtualLocation", async () => {
    mocks.event = makeEvent({ locationType: "online", venue: "https://meet.example.com/abc" });

    const tree = await EventLayout({
      children: createElement("p", null, "page content"),
      ...route("lagos-tech-summit"),
    });
    const script = collectElements(tree).find((element) => element.type === "script");
    const html = String(
      (script?.props.dangerouslySetInnerHTML as { __html: string } | undefined)?.__html
    );

    expect(JSON.parse(html).location).toEqual({
      "@type": "VirtualLocation",
      url: "https://meet.example.com/abc",
    });
  });
});

describe("AC-011: a data outage does not take the page down", () => {
  test("AC-011: a failed metadata fetch falls back to the not-found shell without throwing", async () => {
    mocks.failure = new Error("Convex unavailable");

    const metadata = await generateMetadata(route("lagos-tech-summit"));

    expect(metadata.title).toBe("Event not found");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  test("AC-011: the layout still renders its children when the event cannot be read", async () => {
    mocks.failure = new Error("Convex unavailable");

    const tree = await EventLayout({
      children: createElement("p", null, "page content"),
      ...route("lagos-tech-summit"),
    });

    const elements = collectElements(tree);
    expect(elements.some((element) => element.type === "script")).toBe(false);
    expect(elements.some((element) => element.type === "p")).toBe(true);
  });

  test("AC-011: the event description is collapsed before it reaches a meta tag", () => {
    expect(eventSummary({ description: "Line one\n\nLine   two" })).toBe("Line one Line two");
  });
});
