import { beforeEach, describe, expect, test, vi } from "vitest";

type Captured = { element: unknown; options: Record<string, number> };

const mocks = vi.hoisted(() => ({
  event: null as Record<string, unknown> | null,
  captured: null as Captured | null,
  calls: [] as string[],
}));

// The real ImageResponse rasterises with resvg; the test inspects the element
// tree it was handed instead, which is what proves the card content.
vi.mock("next/og", () => ({
  ImageResponse: class {
    constructor(element: unknown, options: Record<string, number>) {
      mocks.captured = { element, options };
    }
  },
}));

vi.mock("convex/nextjs", () => ({
  fetchQuery: async (_ref: unknown, args: { slug: string }) => {
    mocks.calls.push(args.slug);
    return mocks.event;
  },
}));

vi.mock("@/convex/_generated/api", () => ({
  api: { events: { getEventBySlug: { __apiName: "events.getEventBySlug" } } },
}));

import Image, {
  alt,
  contentType,
  revalidate,
  size,
} from "@/app/(public)/events/[slug]/opengraph-image";
import type { SeoEvent } from "@/lib/event-seo";

const START = Date.UTC(2026, 10, 29, 10, 0, 0);
const END = Date.UTC(2026, 10, 29, 14, 0, 0);

function makeEvent(overrides: Partial<SeoEvent> = {}): SeoEvent {
  return {
    title: "Lagos Tech Summit",
    description: "A full day of talks about building products in Lagos.",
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
    sponsors: [],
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

function collectText(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string" || typeof node === "number") {
    out.push(String(node));
    return out;
  }

  if (Array.isArray(node)) {
    for (const child of node) collectText(child, out);
    return out;
  }

  if (node && typeof node === "object" && "props" in (node as ElementNode)) {
    collectText((node as ElementNode).props?.children, out);
  }

  return out;
}

async function renderCard(event: SeoEvent) {
  mocks.event = event as unknown as Record<string, unknown>;
  mocks.captured = null;
  await Image(route(event.slug));
  return mocks.captured as unknown as Captured;
}

beforeEach(() => {
  mocks.event = makeEvent() as unknown as Record<string, unknown>;
  mocks.captured = null;
  mocks.calls = [];
  vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://example.convex.cloud");
});

describe("AC-003: the generated share image describes the event", () => {
  test("AC-003: the card composes the title, date, time, place, category and organizer", async () => {
    const captured = await renderCard(makeEvent());
    const text = collectText(captured.element);
    const joined = text.join("\n");

    expect(joined).toContain("Lagos Tech Summit");
    expect(joined).toContain("TECHNOLOGY");
    expect(joined).toContain("IVENT");
    expect(joined).toContain("29 November 2026");
    expect(joined).toMatch(/\b(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/);
    expect(joined).toContain("11:00 – 15:00");
    expect(joined).toContain("Lagos, Nigeria");
    expect(joined).toContain("Ada Organizer");
  });

  test("AC-003: the image is a 1200x630 PNG cached for an hour", async () => {
    const captured = await renderCard(makeEvent());

    expect(captured.options).toMatchObject({ width: 1200, height: 630 });
    expect(size).toEqual({ width: 1200, height: 630 });
    expect(contentType).toBe("image/png");
    expect(alt).toBe("Event preview image");
    expect(revalidate).toBe(3600);
  });

  test("AC-003: the card is drawn on the event theme colour", async () => {
    const captured = await renderCard(makeEvent({ themeColor: "#0f766e" }));
    const root = collectElements(captured.element)[0];

    expect((root.props.style as { backgroundColor?: string }).backgroundColor).toBe("#0f766e");
  });

  test("AC-003: a https cover is embedded and a data URL is not", async () => {
    const remote = await renderCard(makeEvent());
    const images = collectElements(remote.element).filter((element) => element.type === "img");
    expect(images).toHaveLength(1);
    expect(images[0].props.src).toBe("https://cdn.example.com/cover.jpg");

    const inline = await renderCard(
      makeEvent({ coverImageUrl: "data:image/png;base64,AAAA" })
    );
    expect(collectElements(inline.element).some((element) => element.type === "img")).toBe(false);
  });
});

describe("AC-004: edge-case events still render within bounds", () => {
  test("AC-004: a very long title is truncated and steps down a font size", async () => {
    const longTitle = "An extremely long event title ".repeat(5).trim();
    const captured = await renderCard(makeEvent({ title: longTitle }));
    const titleNode = collectElements(captured.element).find(
      (element) =>
        typeof element.props?.children === "string" &&
        (element.props.children as string).startsWith("An extremely long event title")
    );

    expect(titleNode).toBeDefined();
    const rendered = String(titleNode?.props.children);
    expect(rendered.length).toBeLessThanOrEqual(96);
    expect(rendered.endsWith("…")).toBe(true);
    expect((titleNode?.props.style as { fontSize?: number }).fontSize).toBe(46);

    const short = await renderCard(makeEvent({ title: "Short title" }));
    const shortNode = collectElements(short.element).find(
      (element) => element.props?.children === "Short title"
    );
    expect((shortNode?.props.style as { fontSize?: number }).fontSize).toBe(64);
  });

  test("AC-004: a missing city falls back to a readable place line", async () => {
    const captured = await renderCard(makeEvent({ city: undefined }));
    const text = collectText(captured.element).join("\n");

    expect(text).toContain("Location to be announced");
    expect(text).not.toContain("undefined");
  });

  test("AC-004: an online event reads as Online event rather than a blank place", async () => {
    const captured = await renderCard(
      makeEvent({ locationType: "online", city: undefined, country: undefined })
    );

    expect(collectText(captured.element).join("\n")).toContain("Online event");
  });

  test("AC-004: missing cover, theme colour and organizer still produce a complete card", async () => {
    const captured = await renderCard(
      makeEvent({
        coverImageUrl: undefined,
        themeColor: undefined,
        organizerName: "",
        city: undefined,
      })
    );
    const elements = collectElements(captured.element);
    const text = collectText(captured.element).join("\n");

    expect(elements.some((element) => element.type === "img")).toBe(false);
    expect((elements[0].props.style as { backgroundColor?: string }).backgroundColor).toBe(
      "#1e3a8a"
    );
    expect(text).toContain("Lagos Tech Summit");
    expect(text).toContain("29 November 2026");
    expect(text).not.toContain("undefined");
    expect(captured.options).toMatchObject({ width: 1200, height: 630 });
  });
});

describe("AC-005: the image route for an unknown slug", () => {
  test("AC-005: an unknown slug responds 404 and renders no card", async () => {
    mocks.event = null;

    const response = (await Image(route("does-not-exist"))) as unknown as Response;

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not found");
    expect(mocks.captured).toBeNull();
    expect(mocks.calls).toEqual(["does-not-exist"]);
  });
});
