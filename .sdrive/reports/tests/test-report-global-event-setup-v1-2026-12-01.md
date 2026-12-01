# Test Report: Global Event Setup (v1)

## 1. Summary
- **Date:** 2026-12-01
- **Feature:** global-event-setup
- **Version:** v1
- **Total ACs:** 10
- **Tested ACs:** 10
- **Coverage:** 100%
- **Tests Passed:** 309/309 for the repository suite (0 failed, 0 skipped)
- **Evidence:** `.sdrive/governance/global-event-setup/v1/test-evidence.json` (exit 0, commit `2d67c2b`, TEST-001…TEST-012)

## 2. AC → Test Mapping
| AC ID | Test ID | File | Status |
|-------|---------|------|--------|
| AC-001 | TEST-005, TEST-002 | test/global-event-setup/create-event-form-currency.test.tsx, create-event-validation.test.ts | ✅ Pass |
| AC-002 | TEST-001, TEST-004 | test/global-event-setup/currency.test.ts, price-surfaces.test.tsx | ✅ Pass |
| AC-003 | TEST-005 | test/global-event-setup/create-event-form-currency.test.tsx | ✅ Pass |
| AC-004 | TEST-002 | test/global-event-setup/create-event-validation.test.ts | ✅ Pass |
| AC-005 | TEST-004, TEST-006 | price-surfaces.test.tsx, event-detail.test.tsx | ✅ Pass |
| AC-006 | TEST-003 | test/global-event-setup/analytics-currency.test.ts | ✅ Pass |
| AC-007 | TEST-007 | explore.test.tsx, explore-slug.test.tsx | ✅ Pass |
| AC-008 | TEST-001, TEST-006 | currency.test.ts, event-detail.test.tsx | ✅ Pass |
| AC-009 | TEST-002 | test/global-event-setup/create-event-validation.test.ts | ✅ Pass |
| AC-010 | TEST-004 | test/global-event-setup/price-surfaces.test.tsx | ✅ Pass |

## 3. What each suite proves
- **TEST-001 (currency):** supported codes are sorted and accepted, unknown codes are rejected, resolution falls back event → platform → USD, and JPY/KWD/invalid formatting stays correct.
- **TEST-002 (create event):** `eur` normalises to EUR with a canonical country, missing currency takes the platform default, ZZZ and Atlantis write nothing, physical events require a city, and online events keep their currency without a location.
- **TEST-003 (analytics):** USD and EUR produce two buckets with `revenueMixed: true` and no combined total; a single JPY event reports 1,200; the time series lists both currencies.
- **TEST-004 (price surfaces):** no naira literal or static `country-state-city` import remains on a client surface; every price surface uses `formatCurrency` plus `resolveEventCurrency`.
- **TEST-005 (form cascade):** a paid form preselects the platform currency and previews €12.50; choosing Germany then Berlin fills the city datalist from the selected country.
- **TEST-006 (public page):** a EUR event renders `€5,000` instead of `₦5000`, including the register modal.
- **TEST-007 (explore):** the heading is “Popular around the world” and location lines use the event country, not a hard-coded Nigeria.

## 4. Not verified in this environment
- Production build and Lighthouse need a Convex deployment URL. The change adds no dependency and defers the country dataset behind a dynamic import.
