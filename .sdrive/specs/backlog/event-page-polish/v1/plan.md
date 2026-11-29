# Plan: Event Page Polish (v1)

## Architecture Summary

The public event page stays a client component. A new **server layout** for the same segment owns
per-event metadata and the schema.org `Event` JSON-LD, reading the event through the existing public
`getEventBySlug` query with Convex's Next.js server client. A colocated **opengraph-image route**
renders a 1200x630 image with `next/og` `ImageResponse` from the same query and revalidates hourly.
Title, description, canonical, and image-field logic lives in **one pure helper module**
(`lib/event-seo.ts`) so the layout and the image route cannot disagree.

Sponsor logos are an **optional embedded array** on `events`, validated by Convex validators and Zod,
uploaded through the existing `generateUploadUrl` mutation, rendered with the existing `SmartImage`
wrapper, and cleaned up by the existing `deleteEvent` storage pass. No join table, no migration,
no new package.

## Components

| Component | Action | Requirements |
|---|---|---|
| `app/(public)/events/[slug]/layout.tsx` | create | FR-001, FR-002, FR-004, FR-012 |
| `app/(public)/events/[slug]/opengraph-image.tsx` | create | FR-005, FR-011, FR-013 |
| `lib/event-seo.ts` | create | FR-001, FR-003, FR-004 |
| `app/layout.tsx` | modify | FR-001, FR-003 |
| `convex/schema.ts` | modify | FR-007 |
| `convex/events.ts` | modify | FR-006, FR-007, FR-009, FR-010 |
| `app/(main)/create-event/page.tsx` | modify | FR-008 |
| `app/(main)/create-event/_components/sponsor-editor.tsx` | create | FR-008 |
| `app/(public)/events/[slug]/page.tsx` | modify | FR-009 |
| `components/SmartImage.tsx` | reuse | FR-009 |
| `components/ui/card.tsx` | reuse | FR-009 |
| `components/ui/input.tsx`, `button.tsx`, `label.tsx` | reuse | FR-008 |
| `hooks/useConvexQuery.ts` | reuse | FR-009 |
| `lib/data.ts` | reuse | FR-005 |
| `convex/helpers.ts` | reuse | NFR-001, NFR-002, NFR-003 |

**Anti-redundancy:** no sponsor, metadata, `openGraph`, or `opengraph-image` code exists in the
repository today. The existing image resolver, upload mutation, rate limiter, card/input/button/label
primitives, `SmartImage` fallback wrapper, and category labels are reused rather than duplicated.
`node .sdrive/scripts/anti-redundancy.js` was run against the planned items; it reports bare filenames
against a flat asset inventory and returned false negatives for files that plainly exist, so the
decisions above come from a direct repository search.

## Data Model

- **`events.sponsors`** - optional array of `{ name: string, logo?: string }`, at most six. Optional
  keeps every existing row valid; Convex needs no migration.
- **`users`** - unchanged.
- Logo values follow the same three-source convention as `coverImage` (storage id, `data:` URI, https
  URL) through the existing `resolveImageUrl` helper, so the client page and the metadata render the
  same picture.

Flow: form submits sponsors -> `createEvent` trims and validates -> row inserted -> `getEventBySlug`
resolves logos to URLs -> page, metadata, and image route read the same resolved shape -> `deleteEvent`
removes storage-backed logos with the cover.

## Key Decisions

| ID | Decision | Rationale |
|---|---|---|
| D-001 | Metadata in a server segment layout, not a page rewrite | The page is a client component that cannot export `generateMetadata`; a layout adds metadata without changing the page's data path or bundle |
| D-002 | Explicit `openGraph.images` pointing at the image route | Gives control of alt text and dimensions and avoids the `generateImageMetadata` indirection for a single image |
| D-003 | One `lib/event-seo.ts` for URL, metadata, JSON-LD, and field picking | The layout and the image route must describe the same event; duplicating string assembly would drift |
| D-004 | Storage-only logo references, no external URLs authored by users | Prevents an unreviewed remote image surface (tracking pixels, SSRF-shaped fetches); the resolver still tolerates legacy values |
| D-005 | Sponsors embedded in the event, not a table | Six rows with no querying, sharing, or lifecycle of their own; a table would be unused structure |
| D-006 | One-hour revalidation on the image and metadata read | Bounds staleness while keeping a shared link cheap to serve; editing arrives with BP-009 |
| D-007 | Pipe separator in the title, set once in the root template | AC-001 fixes the format; a root `title.template` keeps every page consistent |

## Metadata Contract

| Field | Source |
|---|---|
| `title` | event title composed with the root template (`%s \| Ivent`) |
| `description` | first 160 characters of the description, whitespace collapsed |
| `alternates.canonical` | absolute event URL from `SITE_URL` |
| `openGraph.type` | `website` |
| `openGraph.images` | `/events/<slug>/opengraph-image`, 1200x630, alt is the event title |
| `twitter.card` | `summary_large_image` |
| `robots` | `index, follow` when found; `noindex` when not |
| JSON-LD | one schema.org `Event` block, public fields only, `<` escaped |

## Verification & Test Handoff

Implementation verification is limited to formatter, linter, `tsc --noEmit`, governance validation,
and manual rendered-output checks (task P3). Test authoring and execution belong to `/sdrive:test`;
this plan creates no test task. The Test agent should cover: metadata fields per event, JSON-LD
validity and escaping, 404 behaviour for both routes, sponsor validation limits, sponsor rendering
with zero and six sponsors at 360px, and cleanup of storage-backed logos on delete.

## Risks

| Risk | Mitigation |
|---|---|
| Two reads per view | Public query is indexed by slug; the client keeps its existing hook and no preload is added |
| Stale preview after an event changes | One-hour window; explicit revalidation when BP-009 lands |
| Orphaned logos from abandoned drafts | Best-effort deletion on removal and delete; bounded residue |
| Unusual text breaks image generation | Field picking with defaults and bounded truncation; no remote font fetch |
| Metadata and page disagree on host | Both call the same helper; `SITE_URL` is read in one place |

## Dependencies

- `next/og` `ImageResponse` and the metadata API - bundled with Next.js 16, no install.
- `convex/nextjs` `fetchQuery` - inside the installed `convex` package; first use in this app.
- Existing: public event query, upload mutation, image resolver, rate limiter, Zod, UI primitives.
