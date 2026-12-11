# Test Report: Organizer Public Profile and Verified Badge (v1)

## 1. Summary
- **Date:** 2026-12-10
- **Feature:** organizer-public-profile-and-verified-badge
- **Version:** v1
- **Branch:** `feature/BP-012` (base `main`), commit `377e6e9`
- **Total ACs:** 18
- **Tested ACs:** 18
- **Coverage:** 100%
- **Tests Passed:** 88/88
- **Exit code:** 0
- **Evidence:** `.sdrive/governance/organizer-public-profile-and-verified-badge/v1/test-evidence.json`

## 2. AC → Test Mapping
| AC ID | Test ID | File | Status |
|-------|---------|------|--------|
| AC-001 | TEST-101 | test/organizer-profile/profile-backend.test.ts, profile-ui.test.tsx | ✅ Pass |
| AC-002 | TEST-102 | test/organizer-profile/profile-backend.test.ts | ✅ Pass |
| AC-003 | TEST-101 | test/organizer-profile/profile-domain.test.ts, profile-ui.test.tsx | ✅ Pass |
| AC-004 | TEST-103 | test/organizer-profile/profile-backend.test.ts (slug uniqueness + immutability), profile-domain.test.ts (rules) | ✅ Pass |
| AC-005 | TEST-104 | test/organizer-profile/profile-backend.test.ts | ✅ Pass |
| AC-006 | TEST-105 | test/organizer-profile/profile-backend.test.ts, profile-ui.test.tsx | ✅ Pass |
| AC-007 | TEST-106 | test/organizer-profile/profile-backend.test.ts, profile-ui.test.tsx | ✅ Pass |
| AC-008 | TEST-107 | test/organizer-profile/profile-backend.test.ts, profile-ui.test.tsx | ✅ Pass |
| AC-009 | TEST-103 | test/organizer-profile/profile-domain.test.ts (eligibility), profile-backend.test.ts (projection), profile-ui.test.tsx (badge rendering) | ✅ Pass |
| AC-010 | TEST-104 | test/organizer-profile/profile-domain.test.ts (allow-list projection), profile-backend.test.ts (no private fields over the wire) | ✅ Pass |
| AC-011 | TEST-105 | test/organizer-profile/profile-domain.test.ts (request validation), profile-backend.test.ts (submission) | ✅ Pass |
| AC-012 | TEST-111 | test/organizer-profile/profile-backend.test.ts | ✅ Pass |
| AC-013 | TEST-112 | test/organizer-profile/profile-backend.test.ts, profile-ui.test.tsx | ✅ Pass |
| AC-014 | TEST-113 | test/organizer-profile/profile-backend.test.ts, profile-ui.test.tsx | ✅ Pass |
| AC-015 | TEST-106 / TEST-114 | profile-domain.test.ts (decision reasons), profile-backend.test.ts (rejection + reapplication), profile-ui.test.tsx (reason required) | ✅ Pass |
| AC-016 | TEST-115 | test/organizer-profile/profile-backend.test.ts, profile-ui.test.tsx | ✅ Pass |
| AC-017 | TEST-116 | test/organizer-profile/profile-backend.test.ts | ✅ Pass |
| AC-018 | TEST-107 | test/organizer-profile/profile-ui.test.tsx (labels, focus order, axe sweep) | ✅ Pass |

Test ids are unique per file — AC-003/TEST-101 and AC-001/TEST-101 both denote "the first AC clause of that file". `traceability.json` carries the canonical `TEST-1xx` set (TEST-101 … TEST-116).

No test is skipped and no `.skip`/`.only` marker is present.

## 3. Failures
| Test | Reason | Blocking |
|------|--------|----------|
| None | — | No |

## 4. Notes
- Run command: `node .sdrive/reports/tests/run-feature-evidence.js organizer-profile` — 3 files, 88 tests, 0 failed, exit 0.
- Full repository suite (`npm run test`): 90 files, 496 tests passed.
- `test/admin-dashboard-update/command-palette.test.tsx` was adjusted: BP-012 adds an “Organizer verification” command-palette entry, so the test now asserts that exactly one option is `aria-selected` and that the single navigation target starts with `/admin/` instead of pinning a fixed option order.
- `tsc --noEmit` — exit 0. `eslint test/organizer-profile` — exit 0, no warnings.
- `sdrive verify organizer-public-profile-and-verified-badge` — Matched 66, Missing 0; 52 pre-existing components outside this feature’s plan scope are reported as extras (repository-wide scan), no blockers.
- `node .sdrive/scripts/validate-governance.js` — all files valid.
- Test files live in `test/organizer-profile/` (folder name follows the source layout, `test/<subfeature>.<suffix>.<ext>`) while the feature slug stays `organizer-public-profile-and-verified-badge`, so the evidence wrapper is invoked with the directory name.
- `.sdrive/reports/tests/run-feature-evidence.js` previously reported `0 passed / 0 total` because Vitest’s JSON reporter exposes `numPassedTests`/`numFailedTests` (not the Jest-style suite counters) and because long hyphenated slug filters can fail to match; it now enumerates the feature’s test files directly and reads the correct counters.
- UI criteria were exercised in jsdom with Testing Library; the repository has no browser/E2E runner configured.
- No secrets, external services, or new environment variables are used by this feature’s test suite.
