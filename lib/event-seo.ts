import type { Metadata } from "next";
import { getCategoryLabel } from "@/lib/data";

/**
 * Server-side SEO helpers for the public event page (BP-005).
 *
 * The event page is a client component, so the metadata lives in the segment
 * layout and the share image in a colocated `opengraph-image` route. Both call
 * the builders here so the HTML head, the JSON-LD block, and the image can
 * never describe different things (D-003).
 *
 * This module reads `SITE_URL` and must only be imported from server code.
 */

export const SITE_NAME = "Ivent";
export const SITE_DESCRIPTION = "Discover and create amazing events";
const FALLBACK_SITE_URL = "http://localhost:3000";

/** Absolute site origin, without a trailing slash. */
export function siteUrl(): string {
  const configured = process.env.SITE_URL?.trim();
  return (configured || FALLBACK_SITE_URL).replace(/\/+$/, "");
}

/** Join a path onto the canonical origin (FR-003). */
export function absoluteUrl(path: string): string {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${siteUrl()}${suffix}`;
}

export function eventPath(slug: string): string {
  return `/events/${encodeURIComponent(slug)}`;
}

export function eventImagePath(slug: string): string {
  return `${eventPath(slug)}/opengraph-image`;
}

export interface SeoSponsor {
  name: string;
  logoUrl?: string;
}

/** The subset of an event the metadata, JSON-LD, and image route need. */
export interface SeoEvent {
  title: string;
  description: string;
  slug: string;
  startDate: number;
  endDate: number;
  timezone: string;
  category: string;
  locationType: "physical" | "online";
  venue?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  capacity: number;
  registrationCount: number;
  ticketType: "free" | "paid";
  ticketPrice?: number;
  organizerName: string;
  coverImageUrl?: string;
  themeColor?: string;
  sponsors?: SeoSponsor[];
}

/** Collapse whitespace so a multi-line description fits one meta tag. */
export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function truncateText(value: string, max: number): string {
  const collapsed = collapseWhitespace(value);
  if (collapsed.length <= max) return collapsed;
  const cut = collapsed.slice(0, max - 1);
  const boundary = cut.lastIndexOf(" ");
  return `${(boundary > 40 ? cut.slice(0, boundary) : cut).trimEnd()}…`;
}

/** Meta description: 160 characters, never mid-word (FR-002). */
export function eventSummary(event: Pick<SeoEvent, "description">): string {
  return truncateText(event.description, 160);
}

function safeTimeZone(timeZone?: string): string {
  if (!timeZone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone }).format(new Date());
    return timeZone;
  } catch {
    return "UTC";
  }
}

/** Human date in the event timezone, e.g. "Saturday 29 November 2026". */
export function formatEventDate(event: Pick<SeoEvent, "startDate" | "timezone">): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: safeTimeZone(event.timezone),
  }).format(new Date(event.startDate));
}

/** Human time range, e.g. "10:00 – 14:00". */
export function formatEventTime(event: Pick<SeoEvent, "startDate" | "endDate" | "timezone">): string {
  const timeZone = safeTimeZone(event.timezone);
  const formatter = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  });
  return `${formatter.format(new Date(event.startDate))} – ${formatter.format(new Date(event.endDate))}`;
}

/** One-line place for the image and JSON-LD, e.g. "Lagos, Nigeria". */
export function eventLocationLine(
  event: Pick<SeoEvent, "locationType" | "city" | "country">
): string {
  if (event.locationType === "online") return "Online event";
  if (!event.city) return "Location to be announced";
  return [event.city, event.country].filter(Boolean).join(", ");
}

export function eventCategoryLabel(event: Pick<SeoEvent, "category">): string {
  return getCategoryLabel(event.category);
}

/** Theme colour with a dark default, so white text stays legible (CON-301). */
export function eventThemeColor(event: Pick<SeoEvent, "themeColor">): string {
  return event.themeColor || "#1e3a8a";
}

/**
 * Title size for the generated image: long titles step down instead of
 * overflowing the 630px canvas.
 */
export function titleFontSize(title: string): number {
  if (title.length > 70) return 46;
  if (title.length > 45) return 54;
  return 64;
}

/** Per-event metadata for the segment layout (FR-001, FR-002, FR-004). */
export function buildEventMetadata(event: SeoEvent, slug: string): Metadata {
  const url = absoluteUrl(eventPath(slug));
  const imageUrl = absoluteUrl(eventImagePath(slug));
  const description = eventSummary(event);

  return {
    title: event.title,
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      url,
      siteName: SITE_NAME,
      title: event.title,
      description,
      images: [{ url: imageUrl, width: 1200, height: 630, alt: event.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: event.title,
      description,
      images: [imageUrl],
    },
  };
}

/** schema.org Event, public fields only (FR-012). */
export function buildEventJsonLd(event: SeoEvent, slug: string): Record<string, unknown> {
  const url = absoluteUrl(eventPath(slug));
  const image = event.coverImageUrl ? [event.coverImageUrl] : [absoluteUrl(eventImagePath(slug))];

  const location =
    event.locationType === "online"
      ? {
          "@type": "VirtualLocation",
          url: event.venue || url,
        }
      : {
          "@type": "Place",
          name: event.city ? `${event.city} venue` : "Event venue",
          address: {
            "@type": "PostalAddress",
            streetAddress: event.address || undefined,
            addressLocality: event.city || undefined,
            addressRegion: event.state || undefined,
            addressCountry: event.country || undefined,
          },
        };

  const availability =
    event.registrationCount >= event.capacity
      ? "https://schema.org/SoldOut"
      : "https://schema.org/InStock";

  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: collapseWhitespace(event.description),
    startDate: new Date(event.startDate).toISOString(),
    endDate: new Date(event.endDate).toISOString(),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode:
      event.locationType === "online"
        ? "https://schema.org/OnlineEventAttendanceMode"
        : "https://schema.org/OfflineEventAttendanceMode",
    location,
    image,
    url,
    organizer: {
      "@type": "Organization",
      name: event.organizerName,
    },
    offers: {
      "@type": "Offer",
      price: event.ticketType === "free" ? 0 : (event.ticketPrice ?? 0),
      priceCurrency: "NGN",
      availability,
      url,
      validFrom: new Date(event.startDate).toISOString(),
    },
  };
}

/**
 * Serialise JSON-LD for a `<script>` tag. `<`, `>`, `&`, and the line
 * separators are escaped so event text cannot close the script (FR-012, NFR-005).
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
