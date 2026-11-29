import { ImageResponse } from "next/og";
import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import {
  eventCategoryLabel,
  eventLocationLine,
  eventThemeColor,
  formatEventDate,
  formatEventTime,
  titleFontSize,
  truncateText,
  type SeoEvent,
} from "@/lib/event-seo";

/**
 * Per-event share image (FR-005, FR-013).
 *
 * Rendered on demand from the same public query the page uses and cached for an
 * hour, so a link shared in a chat group unfurls with the event, not the site.
 */

export const alt = "Event preview image";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

type ImageProps = {
  params: Promise<{ slug: string }>;
};

async function loadEvent(slug: string): Promise<SeoEvent | null> {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) return null;

  try {
    return await fetchQuery(api.events.getEventBySlug, { slug });
  } catch {
    return null;
  }
}

/** Only remote covers are embedded; inline data URLs would bloat the payload. */
function usableCover(event: SeoEvent): string | undefined {
  const cover = event.coverImageUrl;
  return cover?.startsWith("https://") ? cover : undefined;
}

function renderCard(event: SeoEvent, cover?: string) {
  const title = truncateText(event.title, 96);
  const category = eventCategoryLabel(event).toUpperCase();

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: "56px 64px",
        backgroundColor: eventThemeColor(event),
        color: "#ffffff",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 26,
          letterSpacing: 3,
          opacity: 0.85,
        }}
      >
        <span>{category}</span>
        <span>IVENT</span>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            maxWidth: cover ? 660 : 1000,
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: titleFontSize(title),
              lineHeight: 1.12,
              fontWeight: 700,
            }}
          >
            {title}
          </div>
          <div style={{ display: "flex", marginTop: 30, fontSize: 28, opacity: 0.92 }}>
            {formatEventDate(event)}
          </div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 26, opacity: 0.82 }}>
            {formatEventTime(event)}
          </div>
          <div style={{ display: "flex", marginTop: 8, fontSize: 26, opacity: 0.82 }}>
            {eventLocationLine(event)}
          </div>
        </div>

        {cover ? (
          <img
            src={cover}
            alt=""
            width={360}
            height={340}
            style={{ objectFit: "cover", borderRadius: 24, marginLeft: 40 }}
          />
        ) : null}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 24,
          opacity: 0.8,
        }}
      >
        <span>{event.organizerName}</span>
        <span>ivent</span>
      </div>
    </div>
  );
}

export default async function Image({ params }: ImageProps): Promise<Response> {
  const { slug } = await params;
  const event = await loadEvent(slug);

  if (!event) {
    return new Response("Not found", { status: 404 });
  }

  return new ImageResponse(renderCard(event, usableCover(event)), { ...size });
}
