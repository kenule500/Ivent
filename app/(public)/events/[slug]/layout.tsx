import type { Metadata } from "next";
import { fetchQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import {
  buildEventJsonLd,
  buildEventMetadata,
  serializeJsonLd,
  type SeoEvent,
} from "@/lib/event-seo";

/**
 * Server layout for the public event page (BP-005).
 *
 * The page itself is a client component, so it cannot export `generateMetadata`.
 * This layout owns the per-event head tags and the schema.org Event block, reading
 * the same public query the page reads (FR-001, FR-002, FR-004, FR-012).
 */

export const revalidate = 3600;

type EventRouteProps = {
  params: Promise<{ slug: string }>;
};

async function loadEvent(slug: string): Promise<SeoEvent | null> {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) return null;

  try {
    return await fetchQuery(api.events.getEventBySlug, { slug });
  } catch {
    // A data outage must not take the page down; metadata falls back to a
    // non-indexable shell (NFR-011).
    return null;
  }
}

export async function generateMetadata({ params }: EventRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await loadEvent(slug);

  if (!event) {
    return {
      title: "Event not found",
      robots: { index: false, follow: false },
    };
  }

  return buildEventMetadata(event, slug);
}

export default async function EventLayout({
  children,
  params,
}: EventRouteProps & { children: React.ReactNode }) {
  const { slug } = await params;
  const event = await loadEvent(slug);

  return (
    <>
      {event ? (
        <script
          type="application/ld+json"
          // Escaped by serializeJsonLd, which is the only place event text is
          // rendered as markup (FR-012).
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(buildEventJsonLd(event, slug)),
          }}
        />
      ) : null}
      {children}
    </>
  );
}
