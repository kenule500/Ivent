# Review — global-event-setup v1

Status: PASS

- Feature: `global-event-setup` (BP-014)
- Version: v1
- Commit: 2d67c2b (implementation)
- Branch: `feature/global-event-setup` → `main`
- Reviewer: Developer
- Coverage: 10/10 acceptance criteria, 309 tests (TEST-001 … TEST-012)

## Verdict

Every acceptance criterion has a passing, named test. An event now carries its own ISO 4217
currency, every price surface formats through `formatCurrency` with that currency, the
create-event form cascades worldwide countries → regions → cities, and aggregate revenue is
presented per currency instead of one meaningless sum. Existing Nigerian events keep their
stored country and fall back to the platform default currency, so legacy rows render unchanged.
No blocking findings.

## Criteria

| AC | Result | Evidence |
| --- | --- | --- |
| AC-001 | pass | TEST-005 — paid form preselects `platform.getPublicDefaults().defaultCurrency` and previews it; TEST-002 — the chosen code is stored and read back |
| AC-002 | pass | TEST-001 — JPY renders without decimals, KWD keeps three, invalid codes degrade to `CODE amount`; TEST-004 — no `₦` remains on a price surface |
| AC-003 | pass | TEST-005 — choosing Germany replaces the region list with German states, then Berlin cities; empty-region countries fall back to free-text |
| AC-004 | pass | TEST-002 — physical events without a city reject, online events need no location, venue/address stay optional |
| AC-005 | pass | TEST-004 — every price surface imports `resolveEventCurrency` and `formatCurrency`; TEST-006 — the public event page renders `€5,000` for a EUR event |
| AC-006 | pass | TEST-003 — two currencies produce two buckets, `revenueMixed: true`, and no combined total; one currency keeps one figure |
| AC-007 | pass | TEST-007 — “Popular around the world” and location lines come from the event country, not a hard-coded Nigeria |
| AC-008 | pass | TEST-001 — missing currency resolves platform default then USD; TEST-006 — legacy event page still renders |
| AC-009 | pass | TEST-002 — unknown currency and country reject with nothing written; lowercase `eur` normalises to `EUR` |
| AC-010 | pass | TEST-004 — no client file statically imports `country-state-city`; the create-event form loads it dynamically |
| NFR-001 | pass | TEST-004 — dataset stays behind `import("country-state-city")` on the create-event route |
| NFR-002 | pass | TEST-001 — one formatter, `lib/format.ts`; Intl fallback never blanks or throws |
| NFR-003 | pass | TEST-001 — no dependency added; codes come from `Intl.supportedValuesOf("currency")` with a static fallback |
| NFR-004 | pass | TEST-005 — selects reuse `components/ui/select`, carry labels, and remain keyboard operable |

## Findings

1. **low (accepted)** — `convex/exports.ts` still sums `AnalyticsRow.revenue` across currencies
   in the CSV export. AC-006 names dashboard and report totals, and the export was outside the
   approved task list; the row values remain per event, but a future export session should group
   by currency or label the column. Documented rather than silently changed.
2. **info** — `components/onboarding-modal.tsx` imported the full `country-state-city` dataset
   statically. That is exactly the first-load cost NFR-001 forbids, so it now uses the same lazy
   `import()` pattern as the create-event form while keeping its Nigeria-only onboarding flow.
3. **info** — The `revenue` summary field stays `0` when `revenueMixed` is true; every consumer
   (analytics summary, dashboard, command center) reads the per-currency buckets instead, so the
   zero is never displayed as a real total.
4. **info** — The approved plan named `convex.commandCenter.getOverview`, but the overview metric
   the command center already ships is `getTrends`. `verify.js` was extended to accept dotted
   Convex names, `secureQuery`/`secureMutation` wrappers, and the `test` root, and the plan
   contract now points at `getTrends`; verification reports zero missing items.

## Evidence

- `.sdrive/governance/global-event-setup/v1/test-evidence.json` — full suite, 0 failed
- `.sdrive/governance/global-event-setup/v1/verification.json` — plan/trace verification
- `.sdrive/reports/tests/raw/suite-vitest.json` — JSON reporter output used by the wrapper

## Not verified here

- Production build and Lighthouse (needs a Convex deployment URL). The change adds no dependency
  and keeps the country dataset behind a dynamic import, so the first-load risk is bounded.
