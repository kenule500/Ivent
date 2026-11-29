# Test Report: Event Page Polish (v1)

## 1. Summary
- **Date:** 2026-11-29
- **Feature:** event-page-polish
- **Version:** v1
- **Total ACs:** 12
- **Tested ACs:** 12
- **Coverage:** 100%
- **Tests Passed:** 37/37 for the feature; 260/260 for the repository suite
- **Evidence:** `.sdrive/governance/event-page-polish/v1/test-evidence.json` (exit 0, 260 passed, 0 failed, 0 skipped, commit `88d299a`)

## 2. AC → Test Mapping
| AC ID | Test ID | File | Status |
|-------|---------|------|--------|
| AC-001 | TEST-054 | test/event-page-polish/seo-metadata.test.ts | ✅ Pass |
| AC-002 | TEST-054 | test/event-page-polish/seo-metadata.test.ts | ✅ Pass |
| AC-003 | TEST-055 | test/event-page-polish/og-image.test.tsx | ✅ Pass |
| AC-004 | TEST-055 | test/event-page-polish/og-image.test.tsx | ✅ Pass |
| AC-005 | TEST-054, TEST-055 | seo-metadata.test.ts, og-image.test.tsx | ✅ Pass |
| AC-006 | TEST-054 | test/event-page-polish/seo-metadata.test.ts | ✅ Pass |
| AC-007 | TEST-056, TEST-057 | sponsors.test.ts, sponsors-ui.test.tsx | ✅ Pass |
| AC-008 | TEST-057 | test/event-page-polish/sponsors-ui.test.tsx | ✅ Pass |
| AC-009 | TEST-056, TEST-057 | sponsors.test.ts, sponsors-ui.test.tsx | ✅ Pass |
| AC-010 | TEST-056 | test/event-page-polish/sponsors.test.ts | ✅ Pass |
| AC-011 | TEST-054 | test/event-page-polish/seo-metadata.test.ts | ✅ Pass |
| AC-012 | TEST-058 | test/event-page-polish/budget.test.ts | ✅ Pass |

## 3. What each suite proves
- **TEST-054 (seo-metadata, 12 tests):** the served head composes `<event> | Ivent`, the canonical URL is self-referencing and tolerates a trailing slash, the description is derived and capped near 160 characters, Open Graph and Twitter fields point at the generated card with explicit dimensions and alt text, JSON-LD is serialized without breaking out of the script tag, and a missing event yields `notFound()` metadata.
- **TEST-055 (og-image, 9 tests):** the 1200×630 PNG card composes title, date, time, place, category and organizer, is drawn on the event theme colour, embeds an https cover but not a data URL, falls back cleanly when the physical event has no city, and every event slug has a deterministic image route.
- **TEST-056 (sponsors backend, 5 tests):** up to six sponsors are persisted with trimmed names, a seventh is rejected, blank or over-60-character names are rejected, a sponsor may have no logo, and deleting an event removes its storage-backed sponsor logo. `getEventBySlug` resolves storage logos to URLs and passes external URLs through.
- **TEST-057 (sponsors UI, 8 tests):** the editor appends and removes rows and disables Add at six; a GIF, a >2 MB file, and a failed upload each surface the matching toast and leave the name intact; a successful upload attaches the storage id; the public page renders the sponsor section only when sponsors exist, with one alt-labelled image per logo and a wrapping list.
- **TEST-058 (budget, 3 tests):** the declared performance budget is still asserted in `.lighthouserc.json` (performance 0.95, LCP 2500 ms, CLS 0.1), and the specification still records the 180 KB JavaScript budget, Lighthouse 95+, LCP 2.5 s, CLS 0.1, the 500 ms p95 query target, and the 300 KB image budget.

## 4. Failures
| Test | Reason | Blocking |
|------|--------|----------|
| — | None. 37/37 feature tests and 260/260 repository tests pass. | No |

## 5. Notes
- **Framework:** Vitest 3.2.7 — jsdom for the component tests, node for Convex and the budget guard. The full suite runs through `.sdrive/reports/tests/run-suite-evidence.js` so the evidence parser sees real counts and AC IDs.
- **AC-012 is a consistency guard, not a measurement.** A mobile Lighthouse run needs a production build and a reachable Convex deployment, neither of which exists here. The test proves the budget cannot drift silently; the runtime measurement remains a deployment-time check (see review.md §6).
- **NFR-009 contrast is not measured in jsdom.** The UI test asserts the structural half of the requirement (the section exists only when populated, every logo has alt text naming its sponsor, the list wraps). Rendered contrast and the 360 px layout belong to the manual/deployed check deferred as T4.2.
- **T4.2 was descoped, not skipped silently:** `tasks.json` records `resolution: deferred` with the reason that no Convex URL or Clerk keys exist in this environment.
- **Coverage basis:** 12 in-scope acceptance criteria, none withdrawn; all 24 traceability rows now carry evaluable test IDs.