# Plan: Global Event Setup (v1)

## Architecture

### Approach

Currency and place are moved onto the event, then every surface that renders either one is pointed at the event's own values instead of a global constant.

1. **Data first.** `events.currency` becomes an optional ISO 4217 code. `createEvent` accepts it, validates it, and stamps it from the platform default when omitted, so an old client keeps working and a new event always has a currency. The country keeps its existing display-name column; the mutation now validates the submitted name against the ISO 3166-1 list that `convex/platform.ts` already imports.
2. **One formatting path.** A small shared module (`lib/currency.ts`) normalises codes and resolves an event's effective currency. It does not format: `lib/format.ts#formatCurrency` already owns formatting and is reused everywhere, so there is no second formatter to drift.
3. **The form follows the country.** `country-state-city` already ships every country, region, and city and is already dynamically imported on create-event. The form swaps the fixed `"NG"` lookups for the selected country's, and falls back to free text when a country has no regions or a city is missing from the dataset.
4. **Totals stop lying.** `convex/analytics.ts` sums revenue across events into one number; that becomes a per-currency map. The UI shows the single figure when there is one currency and a labelled breakdown when there is more than one. The same treatment goes to the event report, the event dashboard, and the command-center revenue metric.
5. **Copy stops asserting Nigeria.** Two public strings are made data-driven or neutral.
6. **Legacy rows are read, not migrated.** A missing currency resolves to the current platform default; a stored country string keeps rendering. No backfill mutation is introduced.

### Components

| Component | Action | Description |
| --- | --- | --- |
| `convex/schema.ts` | modify | Add `currency: v.optional(v.string())` to `events`, next to `ticketPrice`. |
| `lib/currency.ts` | create | `supportedCurrencyCodes()` (Intl with a static fallback list), `normalizeCurrencyCode()`, `resolveEventCurrency(event, platformDefault)`, and `isSupportedCurrency()`. No formatting logic. |
| `convex/events.ts` | modify | `createEvent` accepts optional `currency`, validates currency and country, enforces physical location requirements, stamps the platform default. Returns the event id as today. |
| `convex/platformData.ts` | reuse | `supportedCurrencies()`, `readSettings()`, and `withDefaults()` already provide the ISO list and the default currency. |
| `convex/reports.ts` | modify | Event report payload gains `currency`; revenue stays in the event's currency. |
| `convex/dashboard.ts` | modify | Event dashboard stats gain the event's `currency` alongside `totalRevenue`. |
| `convex/analytics.ts` | modify | `summarize` and `buildSeries` return revenue per currency instead of a single summed number; `getSummary` and `getTimeSeries` expose it. |
| `convex/commandCenter.ts` | modify | The revenue metric is scoped to one currency or reported as a breakdown, never a raw cross-currency sum. |
| `app/(main)/create-event/page.tsx` | modify | Currency selector, country/state/city cascade, conditional location rules, currency-aware price input. |
| `app/(public)/events/[slug]/page.tsx` | modify | Price, location line, and register modal props use the event's currency and country. |
| `app/(public)/events/[slug]/_components/register-modal.tsx` | modify | Price passed in as a formatted string or as amount + currency; no literal naira. |
| `app/(main)/my-events/[eventId]/page.tsx` | modify | Ticket price and revenue render in the event's currency. |
| `components/admin/event-details-modal.tsx` | modify | Price renders through `formatCurrency` with the event's currency. |
| `app/admin/reports/[eventId]/page.tsx` | modify | Uses the report payload's event currency instead of the platform default. |
| `app/admin/dashboard/page.tsx` | modify | Event revenue uses the event currency; platform revenue shows a per-currency breakdown. |
| `app/admin/analytics/page.tsx` and analytics components | modify | Summary and revenue series render a single currency or a breakdown. |
| `app/(public)/explore/page.tsx` | modify | Replace "Popular Across Nigeria" with neutral platform copy. |
| `app/(public)/explore/[slug]/page.tsx` | modify | Location line uses the event's country, not a hard-coded ", Nigeria". |
| `test/global-event-setup/*` | create | Unit and render tests for the helpers, mutation validation, per-currency aggregation, and price surfaces. |

### Referenced Requirements

FR-001, FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, FR-008, FR-009, NFR-001, NFR-002, NFR-003, NFR-004.

## Data Model

### Entities

**events** (update)

| Field | Type | Nullable | Action |
| --- | --- | --- | --- |
| currency | string (ISO 4217) | yes | add |
| country | string (ISO 3166-1 display name) | yes | no_change |
| city | string | yes | no_change |
| state | string | yes | no_change |
| ticketPrice | number (major units) | yes | no_change |
| ticketType | "free" \| "paid" | no | no_change |

**platformSettings** (no_change) — `defaultCurrency` stays the source of the default and is never rewritten by event creation.

### Flow Description

Create-event reads the platform settings for the default currency, the organizer picks a currency and a country, the country drives the region and city lists, and the mutation validates the currency against ISO 4217 and the country against ISO 3166-1 before inserting the event with its own `currency`. Public and admin reads then resolve `event.currency ?? platformDefault` and format through `formatCurrency`. Analytics groups revenue by the resolved currency and never adds two currencies together.

## API Contracts

| Method | Path | Action | Auth | Requirements |
| --- | --- | --- | --- | --- |
| POST | `convex.events.createEvent` | modify | yes (Clerk) | FR-001, FR-004, FR-009 |
| GET | `convex.reports.getEventReport` | modify | yes (admin) | FR-005, FR-006 |
| GET | `convex.dashboard.getEventDashboard` | modify | yes (organizer/admin) | FR-005 |
| GET | `convex.analytics.getSummary` | modify | yes (admin) | FR-006 |
| GET | `convex.analytics.getTimeSeries` | modify | yes (admin) | FR-006 |
| GET | `convex.commandCenter.getOverview` | modify | yes (admin) | FR-006 |

## Security Considerations

- `createEvent` stays a `secureMutation`; currency and country are validated server-side, not trusted from the form. Unknown currency or country names reject the write (FR-009).
- `country` is stored as a canonical display name resolved from the ISO list, so a crafted string cannot be persisted as a country.
- Admin reads stay behind `requireAdmin`; nothing new is public except the event's own currency, which is already visible through its price.
- No new secrets, payment data, or personal data are introduced.

## Performance Considerations

- `country-state-city` remains imported dynamically by create-event only; the picker's lists are computed from the already-loaded dataset (NFR-001, AC-010).
- `lib/currency.ts` builds its ISO list once per process and caches it.
- Analytics now builds a small map of currency to amount instead of one number; the extra work is O(events × currencies), negligible beside the existing registration scan.
- No new network calls, no new dependency (NFR-003).

## Dependencies

| Name | Type | Action | Notes |
| --- | --- | --- | --- |
| country-state-city | library | no_change | 3.2.1, already installed and already used by create-event and platform options. |
| lib/format.ts | internal | no_change | Single formatting path. |
| lib/currency.ts | internal | add | Code normalisation and event-currency resolution. |

## Risks

| Risk | Mitigation |
| --- | --- |
| Analytics UI changes shape for a shipped screen. | Keep the single-currency case identical to today's card; only the multi-currency case adds a breakdown line. |
| Country name canonicalisation could reject a name an old client sends. | Accept case-insensitive matches and trim; only reject names not in the ISO list. Legacy rows are read, never re-validated. |
| Currency default could be read before settings exist. | `withDefaults` already supplies a fallback; use the same path in `createEvent`. |
| A missed price surface keeps its naira literal. | Add a repository test that fails on `₦` in price paths and a grep in the review. |
