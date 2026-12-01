# Tasks: Global Event Setup (v1)

## P1: Data model and contracts

- [x] **T1.1** Add optional currency to events schema
  Add `currency: v.optional(v.string())` to `convex/schema.ts` and document it as an ISO 4217 code stored with the event. Requirements: FR-001. AC: AC-001, AC-008.
- [x] **T1.2** Create shared currency helpers
  `lib/currency.ts`: cached `supportedCurrencyCodes()` from `Intl.supportedValuesOf("currency")` with a static fallback list, `normalizeCurrencyCode()`, `isSupportedCurrency()`, and `resolveEventCurrency(event, platformDefault)`. Formatting stays in `lib/format.ts`. Requirements: FR-001, FR-005, NFR-002, NFR-003. AC: AC-001, AC-002.
- [x] **T1.3** Validate and stamp currency and country in createEvent
  Accept optional `currency`; validate against the supported list; resolve the platform default through `readSettings`/`withDefaults` when omitted; validate `country` against the ISO 3166-1 names already imported from `country-state-city` and store the canonical name; reject physical events without city/country; reject online events that submit neither. Requirements: FR-001, FR-004, FR-009. AC: AC-001, AC-004, AC-009.
- [x] **T1.4** Expose currency on admin read payloads
  `convex/reports.ts` event payload gains `currency`; `convex/dashboard.ts` stats gain `currency`. No revenue maths changes here. Requirements: FR-005. AC: AC-002.

## P2: Create-event form

- [x] **T2.1** Currency selector with platform default
  Add a labelled select populated from `supportedCurrencyCodes()`, preselected from `usePlatformSettings().currency`, wired into the form schema and submit payload. Requirements: FR-002, NFR-004. AC: AC-001, AC-003.
- [x] **T2.2** Country, region, city cascade
  Replace the fixed `"NG"` lookups with the selected country's states and cities; reset dependent fields on country change; allow free-text city and region when the dataset has none; keep the dynamic import. Requirements: FR-003, NFR-001, NFR-004. AC: AC-003, AC-010.
- [x] **T2.3** Conditional location rules and submit payload
  Physical requires country and city; online does not; venue and address stay optional. Submit sends the canonical country name, state, city, and the chosen currency. Requirements: FR-004, FR-009. AC: AC-004, AC-009.
- [x] **T2.4** Currency-aware price input
  Replace the naira prefix with the selected currency code or symbol and show a formatted preview of the typed amount; remove `₦` from the form. Requirements: FR-005. AC: AC-002, AC-005.

## P3: Price surfaces

- [x] **T3.1** Event page price
  Format `ticketPrice` with `event.currency ?? platformDefault` and pass the resolved currency into the register modal. Requirements: FR-005. AC: AC-002, AC-005.
- [x] **T3.2** Registration dialog and confirmation
  Render the price from props in the event currency; remove the literal naira. Requirements: FR-005. AC: AC-002, AC-005.
- [x] **T3.3** Organizer event detail
  Ticket price and total revenue use the event's currency. Requirements: FR-005. AC: AC-002, AC-005.
- [x] **T3.4** Admin event details modal
  Replace the raw `${event.ticketPrice} per ticket` with `formatCurrency` in the event's currency. Requirements: FR-005. AC: AC-002.
- [x] **T3.5** Admin event report
  Use `report.event.currency` for the price and the revenue tile instead of the platform default. Requirements: FR-005, FR-006. AC: AC-002, AC-006.
- [x] **T3.6** Admin event dashboard
  Format `stats.totalRevenue` in the event's currency. Requirements: FR-005, FR-006. AC: AC-002, AC-006.

## P4: Aggregate totals

- [x] **T4.1** Per-currency analytics on the server
  `summarize` and `buildSeries` return revenue grouped by currency; `getSummary` and `getTimeSeries` expose the breakdown alongside the existing numbers, and `estimateRevenue` is no longer used for a cross-currency total. Requirements: FR-006. AC: AC-006.
- [x] **T4.2** Analytics UI breakdown
  Summary card and revenue chart show the single currency figure when one currency is present and a labelled per-currency breakdown when more than one is; tooltips and deltas never mix currencies. Requirements: FR-006. AC: AC-006.
- [x] **T4.3** Platform dashboard totals
  Dashboard revenue uses the per-currency data and labels a mixed-currency state instead of one sum. Requirements: FR-006. AC: AC-006.
- [x] **T4.4** Command-center revenue metric
  Apply the same rule to `convex/commandCenter.ts` and its card. Requirements: FR-006. AC: AC-006.

## P5: Copy and legacy behavior

- [x] **T5.1** Neutral explore heading
  Replace "Popular Across Nigeria" with platform-neutral copy. Requirements: FR-007. AC: AC-007.
- [x] **T5.2** Explore location line
  Build the location from the event's country instead of appending ", Nigeria". Requirements: FR-007. AC: AC-007.
- [x] **T5.3** Legacy fallbacks and location display
  Missing currency resolves to platform default; missing country falls back to the stored city/state; an online event never renders stale city/state as a place; event page location shows `city, country`. Requirements: FR-008. AC: AC-008.

## P6: Tests and verification

- [x] **T6.1** Currency helper tests
  Cover normalisation, unsupported codes, resolution order, JPY (zero decimals), KWD (three decimals), and the Intl fallback path. Requirements: NFR-002. AC: AC-002.
- [x] **T6.2** createEvent validation tests
  Unknown currency and unknown country reject with nothing written; lowercase codes normalise; physical without city rejects. Requirements: FR-009. AC: AC-009.
- [x] **T6.3** Analytics aggregation tests
  Two events in different currencies produce two buckets and no combined total; a single currency still produces one figure. Requirements: FR-006. AC: AC-006.
- [x] **T6.4** Price surface render tests
  Public event page, register modal, organizer view, admin modal, and report render the event currency; a repository guard fails if a naira literal appears on a price path. Requirements: FR-005. AC: AC-005.
- [x] **T6.5** Lazy-load and full-suite verification
  Assert `country-state-city` is imported only on the create-event route; run lint, typecheck, and the full suite through the JSON-reporter evidence wrapper, then `sdrive verify`. Requirements: NFR-001. AC: AC-010.
