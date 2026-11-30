import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import { calendarFileName, buildIcs } from "@/lib/calendar";
import { absoluteUrl, eventPath } from "@/lib/event-seo";

/**
 * Public ICS feed for one event (FR-001, FR-007).
 *
 * The document is identical for every caller and carries no attendee data, so a
 * short public cache is safe. Unknown slugs answer 404 rather than falling back to
 * another event.
 */

type EventCalendarContext = {
  params: Promise<{ slug: string }>;
};

export async function GET(_request: Request, { params }: EventCalendarContext) {
  const { slug } = await params;

  // Without a backend the documented 404 would be a lie: the event may exist.
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return new Response("Calendar is unavailable.", { status: 503 });
  }

  let event;
  try {
    event = await fetchQuery(api.events.getEventBySlug, { slug });
  } catch {
    return new Response("Calendar is unavailable.", { status: 503 });
  }

  if (!event) {
    return new Response("Event not found.", { status: 404 });
  }

  const body = buildIcs({
    ...event,
    url: absoluteUrl(eventPath(slug)),
  });

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${calendarFileName(slug)}"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
