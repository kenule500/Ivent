---
id: BP-005
name: event-page-polish
version: v1
status: proposed
created: 2026-11-29
updated: 2026-11-29
owner: kenule500
source: .sdrive/product/backlog.md
productItems: [BP-005]
---

# Spec: Event Page Polish

## Overview

### Problem Statement
An event page is the artifact an organizer shares everywhere: WhatsApp, X, LinkedIn, a school group chat. Today that link has no per-event identity. `app/layout.tsx` declares one site-wide `metadata` object, the public event route is a client component that exports no metadata, and no `opengraph-image` exists anywhere in `app/`. A shared event link therefore renders as a generic Ivent card with no image, and search engines index every event under the same title. The page also has nowhere to credit the sponsors organizers already name in the room.

### Goals
- Give every published event its own title, description, canonical URL, and share image.
- Make a shared link render a real preview in social and messaging clients.
- Expose the event to search engines as a structured `Event`.
- Let an organizer add up to six sponsor logos when creating the event, and show them on the page.
- Keep the event page's first-load performance and accessibility floor unchanged.

### Non-Goals
- Editing an existing event's metadata or sponsors; no edit flow exists yet (BP-009).
- A sponsor marketplace, sponsor accounts, sponsor payments, or sponsor analytics.
- Custom domains or per-organizer branding (BP-006).
- A sitemap, a robots policy, or programmatic SEO pages; this version corrects only the event page's own metadata.
- Uploading a hand-made Open Graph image; the image is generated from event data.
- Localisation of metadata copy (BP-014).

### Existing Surface
- `app/layout.tsx` - one static `metadata` object for the whole site (`title: Ivent`).
- `app/(public)/events/[slug]/page.tsx` - `use client`; reads `api.events.getEventBySlug` through `useConvexQuery`; renders title, cover, description, location, organizer, registration card, and share button.
- `convex/events.ts` - public `getEventBySlug` (resolves `coverImageUrl`), `createEvent` (`secureMutation` with `createEventRateLimit`), `generateUploadUrl` (`secureMutation`), `deleteEvent` (ownership check plus storage cleanup).
- `convex/schema.ts` - `events` table with optional `coverImage` and `themeColor`; there is no sponsor field.
- `.sdrive/specs/completed/accessibility-and-performance-hardening/v1/spec.md` - the event-page budget this version must not regress.
- Absent everywhere in `app/`: `metadataBase`, `generateMetadata`, `openGraph`, `twitter`, `opengraph-image`, `robots.ts`, `sitemap.ts`.

### Impact
An organizer's share stops looking like a broken link and starts carrying the event's own name, date, place, and cover. Search results become accurate per event. Sponsors get a visible credit on the page they already fund, without turning Ivent into a sponsorship product.

## User Stories

### US-001: Share an event that looks like an event
As an organizer, I want the link I share to preview with my event's title, date, and image, so that people trust it enough to click.

**Acceptance Criteria:**
- AC-002: Given a published event page URL, fetching it returns Open Graph `og:title`, `og:description`, `og:url`, `og:type` of `website`, a Twitter `summary_large_image` card, and an `og:image` that is that event's generated image with width 1200 and height 630.
- AC-003: Given the generated image request for an event, the image contains the event title, its start date and time, its city or venue, its category, and the organizer name, drawn on the event theme colour (or the default), and the cover image when one exists.

### US-002: Be found and read correctly by search engines
As an organizer, I want search results and crawlers to read my event's own name, date, and place, so that discovery does not route every event through one title.

**Acceptance Criteria:**
- AC-001: Given a published event, the served HTML has a `<title>` of `<event title> | Ivent`, a meta description derived from the event description capped near 160 characters, and a self-referencing absolute canonical URL for that event.
- AC-006: Given the served HTML, a single `application/ld+json` block describes the event as a schema.org `Event` with `name`, `startDate`, `endDate`, `eventStatus`, `location` (place or virtual), and `organizer`; the block parses as valid JSON.
- AC-005: Given a slug that matches no event, the route responds with a not-found status and `noindex` metadata, the image route responds 404, and no other event's title, image, or location appears in either response.

### US-003: Credit sponsors while creating the event
As an organizer, I want to add sponsor names and logos in the create-event form, so that the page I publish already credits them.

**Acceptance Criteria:**
- AC-007: Given the create-event form, the organizer can add and remove up to six sponsors, each with a required name and an optional uploaded logo; saved sponsors appear on the published event page with the sponsor name as the image alt text.
- AC-009: Given a logo upload that fails, exceeds 2 MB, or is not PNG, JPEG, or WebP, the form shows an error for that sponsor, keeps every other field, and still allows the event to be created without that logo.

### US-004: See sponsors on the page
As an attendee, I want to see who sponsored the event, without the page shifting or looking broken.

**Acceptance Criteria:**
- AC-008: Given an event with no sponsors, the page renders no sponsor section, heading, or empty gap; given an event with sponsors, the section appears after the description with one logo per sponsor and no horizontal scroll at 360px wide.
- AC-010: Given an event with sponsor logos is deleted, those logos are removed from Convex storage along with the cover image, and no orphaned file remains referenced.

### US-005: Never ship a wrong or broken preview
As a visitor or a crawler, I want missing or extreme event data handled explicitly, so that a stale or misleading card is never cached.

**Acceptance Criteria:**
- AC-004: Given an event with a very long title, a missing city, no cover image, no theme colour, or no organizer name, the metadata and the generated image still render within their bounds with a deliberate fallback rather than overflow, blank fields, or a thrown error.
- AC-011: Given the metadata data fetch fails or exceeds its bound, the page still renders through its existing client path and metadata falls back to the site defaults instead of failing the request.

### US-006: Keep the event page as fast as it is today
As an attendee on a slow connection, I want the page to stay as fast as it was before the metadata work.

**Acceptance Criteria:**
- AC-012: Given the metadata, structured data, and sponsor additions, the event route's first-load JavaScript does not grow beyond the existing 180 KB gzip budget, and the page still meets the recorded budget of Lighthouse mobile 95+, LCP 2.5 s, and CLS 0.1.

## Requirements

### Functional Requirements
- FR-001: The public event segment MUST export metadata from a server component for that segment (a layout), because the page itself is a client component; the output MUST include title, description, canonical, `robots`, and `metadataBase` resolution. (AC-001, AC-012)
- FR-002: The same metadata MUST include Open Graph and Twitter card fields whose image is the event's generated image route, with explicit width, height, and alt text. (AC-002)
- FR-003: Canonical and image URLs MUST be absolute, derived server-side from `SITE_URL`, falling back to `http://localhost:3000` outside production. (AC-001, AC-002)
- FR-004: The page MUST include exactly one `application/ld+json` script for schema.org `Event`, built from public event fields only. (AC-006)
- FR-005: An `opengraph-image` route for the segment MUST return a 1200 x 630 PNG generated with `ImageResponse` from `next/og`, composing title, start date and time, city or venue, category, organizer name, theme colour, and cover image when present. (AC-003, AC-004)
- FR-006: Server-side metadata and image generation MUST read the event through the existing public `getEventBySlug` query using a Convex HTTP/Next server client; no authenticated query and no attendee data may be involved. (AC-001, AC-006)
- FR-007: The `events` table MUST gain an optional `sponsors` array of at most six `{ name, logo }` objects, where `logo` is a Convex storage id; existing events without the field MUST keep working. (AC-007)
- FR-008: The create-event flow MUST offer a sponsor editor - add, remove, name, upload, preview - validated client-side with Zod and submitted with the event in one `createEvent` call. (AC-007, AC-009)
- FR-009: The event page MUST render a sponsor section only when sponsors exist, resolving each logo through the existing image resolver and rendering it with `next/image` and the sponsor name as alt text. (AC-007, AC-008)
- FR-010: `deleteEvent` MUST delete sponsor logos from storage using the same guarded cleanup applied to the cover image. (AC-010)
- FR-011: An unknown slug MUST produce a not-found response with `noindex`; the image route MUST return 404 rather than a generic card. (AC-005)
- FR-012: Metadata generation MUST be bounded and MUST fall back to the site defaults on a data error or timeout, without changing the page's render path. (AC-011)
- FR-013: The generated image MUST be cached with a revalidation window (one hour) so repeat crawler hits do not re-query Convex on every request. (AC-012)

### Non-Functional Requirements
- NFR-001: Security baseline CON-511 (authentication) - event creation and upload-URL minting MUST remain behind `secureMutation`; there MUST be no unauthenticated path to attach a sponsor logo. (AC-007, AC-009)
- NFR-002: Security baseline CON-512 (authorization) - only the event's organizer may set sponsors; server code MUST reject any other caller, and `deleteEvent` MUST keep its ownership check. (AC-009, AC-010)
- NFR-003: Security baseline CON-514 (rate limiting) - `createEventRateLimit` MUST remain in force on creation, and logo upload-URL minting MUST reuse the existing authenticated mutation or an equivalent token bucket. (AC-009)
- NFR-004: Security baseline CON-515 (input validation) - Convex validators MUST enforce at most six sponsors, a trimmed name of 1 to 60 characters, and a logo value that is a storage id; the Zod schema MUST mirror these rules. (AC-009)
- NFR-005: Security baseline CON-517 (XSS) - sponsor names and all event-derived text MUST render as text, `dangerouslySetInnerHTML` MUST NOT be introduced, and the JSON-LD serializer MUST escape `<` characters. (AC-006, AC-007)
- NFR-006: Security baseline CON-519 (environment) - `SITE_URL` MUST be read on the server only, and no credential or private field may appear in metadata, structured data, or the image. (AC-001, AC-006)
- NFR-007: Security baseline CON-520 (HTTPS) - in production, canonical and image URLs MUST be absolute HTTPS URLs. (AC-001, AC-002)
- NFR-008: Performance - no client JavaScript may be added by this feature; a warm image request SHOULD complete within 500 ms at p95 and produce a PNG under 300 KB, and the event page MUST keep the recorded Lighthouse 95+, LCP 2.5 s, CLS 0.1 budget. (AC-012)
- NFR-009: Accessibility - the sponsor section MUST meet WCAG 2.1 AA contrast, give every logo a meaningful alt text, and remain usable at 360 px without horizontal scrolling. (AC-008)
- NFR-010: SEO correctness - every event page MUST serve exactly one canonical, self-referencing URL, and a not-found page MUST NOT be indexable or carry another event's identity. (AC-001, AC-005)
- NFR-011: Resilience - a metadata or image failure MUST degrade to site defaults or 404; it MUST NOT throw into the page render, and the page MUST remain readable without JavaScript metadata support. (AC-004, AC-011)

## UI/UX & Data Requirements

### Key Screens
- **Event page footer of the content column**: a Sponsor section after the description and before the organizer card - eyebrow heading, a wrapping row of logos sized by height (max 40 px) with the sponsor name beneath or beside, hidden entirely when empty. Reuse `Card` / `CardContent` and the existing theme-colour background treatment.
- **Create-event form**: a compact sponsor editor beside the existing cover-image field - rows with a name input, a logo upload button, a preview thumbnail, and a remove control; an add button disabled at six rows. Errors sit under the row, matching the form's existing error pattern.
- **Share preview**: no new screen; it is the output of the generated image and the metadata.

### Data Model Changes
- `convex/schema.ts` `events` gains `sponsors: v.optional(v.array(v.object({ name: v.string(), logo: v.optional(v.string()) })))`. Optional keeps every existing row valid; no migration script is required.
- `createEvent` accepts and validates the same array; `getEventBySlug` resolves each `logo` to `logoUrl` with the existing `resolveImageUrl` helper, so external, data, and storage sources behave like the cover.
- `deleteEvent` iterates sponsor logos and deletes storage-backed ones; non-storage values are ignored exactly as they are for the cover.
- No change to `users`, `registrations`, or any admin table.

### Metadata Contract
| Field | Source |
|---|---|
| `title` | `<event title> \| Ivent` |
| `description` | first 160 characters of the event description, whitespace collapsed |
| `alternates.canonical` | `${SITE_URL}/events/${slug}` |
| `openGraph.type` | `website` |
| `openGraph.images` | the segment image route, 1200 x 630, alt = event title |
| `twitter.card` | `summary_large_image` |
| `robots` | `index, follow` for a found event; `noindex` for a missing one |
| JSON-LD | schema.org `Event`, public fields only, `<` escaped |

## Edge Cases & Error States

| Scenario | Expected Behaviour |
|---|---|
| Slug matches no event | 404 status, `noindex`, generic site metadata; image route 404; no other event data in the response. |
| Event deleted after a link was shared | Next fetch returns not-found behaviour above; cached previews expire on the image revalidation window. |
| Title longer than the image can hold | Image truncates to a bounded line count with an ellipsis; the HTML title is not truncated. |
| No city, venue, or country | Image and metadata fall back to `Online event` or the country, in that order, never an empty field. |
| No cover image | Image uses the theme colour with a category accent; no broken image or empty frame on the page. |
| Invalid or missing `themeColor` | Falls back to `#1e3a8a`, the existing default. |
| Sponsor logo fails to load on the page | The logo is omitted and the sponsor name still renders; no broken-image icon and no layout gap. |
| Sponsor name contains HTML or script | Rendered as text; JSON-LD escapes it; nothing executes. |
| Organizer removes a sponsor before saving | Storage object is deleted best-effort; a failure is logged, never blocks the save. |
| Convex unreachable during metadata generation | Falls back to site defaults within the bound; the client page still loads and shows its own error state. |
| Crawler requests the image repeatedly | Served from cache for the revalidation window; no Convex query per hit after the first. |
| Event with six sponsors | All six render, wrapping at narrow widths without overflow. |

## Security Baseline

| Control | Status | How this feature satisfies it |
|---|---|---|
| CON-511 Authentication | REQUIRED | `createEvent` and `generateUploadUrl` stay `secureMutation`; sponsor data is only writable through creation. (NFR-001) |
| CON-512 Authorization | REQUIRED | The organizer is the authenticated creator; `deleteEvent` keeps `organizerId === ctx.user._id`; no sponsor mutation endpoint is added. (NFR-002) |
| CON-513 Security headers (Helmet) | NOT APPLICABLE | No Express server; headers remain a `next.config.ts` concern (CON-506). |
| CON-514 Rate limiting | REQUIRED | `createEventRateLimit` remains; upload-URL minting is authenticated and bounded. (NFR-003) |
| CON-515 Input validation | REQUIRED | Convex `v` validators on `sponsors`; Zod mirrors on the form. (NFR-004) |
| CON-516 Injection | NOT APPLICABLE | Convex queries are typed and parameterized; no query strings are assembled. |
| CON-517 XSS | REQUIRED | Text rendering only; JSON-LD escaped; no `dangerouslySetInnerHTML`. (NFR-005) |
| CON-518 CSRF | NOT APPLICABLE | Mutations are Clerk-authenticated Convex calls, not cookie form posts. |
| CON-519 Environment | REQUIRED | `SITE_URL` server-side; no secret or private field in output. (NFR-006) |
| CON-520 HTTPS | REQUIRED | Canonical and image URLs are HTTPS in production. (NFR-007) |

## Accessibility & Performance
- The sponsor row is non-interactive content: no focus target, no motion, and logos carry the sponsor name as alt text (NFR-009).
- The generated image is decorative to screen readers on the page (it is not rendered in the DOM); the metadata alt text carries its meaning for crawlers.
- No new client component is added for metadata; the sponsor editor extends the existing client form, so the event route's bundle is unchanged (NFR-008).

## Dependencies & Risks

### Dependencies
- `next/og` `ImageResponse` - ships with Next.js 16; no new package. (https://nextjs.org/docs/app/api-reference/functions/image-response)
- `convex/nextjs` server client (`fetchQuery`) - part of the installed `convex` package. (https://docs.convex.dev/client/nextjs/app-router/server-rendering)
- Existing: public `getEventBySlug`, `generateUploadUrl`, `resolveImageUrl`, `createEventRateLimit`, `next/image`, Zod, shadcn-style primitives.

### Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Image generation re-queries Convex on every crawler hit | Medium | Medium | Revalidation window (FR-013); bounded query; 404 short-circuit. |
| Two data reads per view (server metadata plus client page) | High | Low | Public query is cheap and indexed by slug; cache the metadata read; do not preload the page. |
| Sponsor logos orphaned in storage when creation is abandoned | Medium | Low | Best-effort delete on removal and on `deleteEvent`; document the residue as acceptable. |
| Metadata diverges from the client-rendered page as events change | Medium | Medium | Both read the same public query; when BP-009 adds editing, add an explicit revalidation call. |
| Image route becomes an abuse vector | Low | Medium | Cache plus hosting-level limits; no user-supplied text is rendered into the image beyond stored event fields. |

## Out of Scope
- Editing metadata or sponsors after publication (BP-009).
- Sponsor marketplace, accounts, payments, or reporting.
- Custom domains, organizer profiles, or verified badges (BP-006, BP-012).
- Sitemap, robots policy beyond `noindex` on not-found, or SEO for explore pages.
- Manual Open Graph uploads or per-event brand kits.
- Localisation of metadata copy (BP-014).

## Research & Standards
- Next.js metadata API and `generateMetadata` - https://nextjs.org/docs/app/api-reference/functions/generate-metadata (v16.4.6, fetched 2026-11-29).
- Next.js `opengraph-image` file convention, including the Promise-shaped `params` prop and `ImageResponse` - https://nextjs.org/docs/app/api-reference/file-conventions/metadata/opengraph-image (v16.4.6, fetched 2026-11-29).
- Convex Next.js App Router server rendering (`fetchQuery`) - https://docs.convex.dev/client/nextjs/app-router/server-rendering (fetched 2026-11-29).
- The Open Graph protocol - https://ogp.me/ (fetched 2026-11-29).
- schema.org `Event` vocabulary - https://schema.org/Event (reference standard; the schema.org host was not resolvable from this environment, so the vocabulary is cited from the published standard rather than fetched).

## Assumptions
- `SITE_URL` is set in production; the codebase already uses it in `convex/emails.ts` and `convex/lifecycleEmails.ts` with a localhost fallback.
- The Next.js server can reach the Convex deployment at request time using `NEXT_PUBLIC_CONVEX_URL`.
- `convex/nextjs` `fetchQuery` is available in the installed Convex 1.41 package; it is not currently imported anywhere, so this is verified during implementation.
- No design reference (Figma or tokens) exists; the sponsor section follows the existing card and theme-colour treatment.
- `.sdrive/skills/` is empty and no skill was installed for this plan: the specification and plan rely on repository context plus the Next.js and Convex documentation above. No approved external skill exists to cite.
- `node_modules` is absent in this checkout; the bundled Next.js guides under `node_modules/next/dist/docs/` could not be read. The API shapes above come from the published v16.4.6 documentation instead (CON-705 still applies at implementation time).

## Open Questions
- Should sponsors be Pro-gated once editing exists (BP-009)? This version is free for all organizers.
- Should the sponsor logo be clickable to a sponsor URL? Deferred: no outbound link in v1, to avoid an unreviewed user-supplied link surface.
