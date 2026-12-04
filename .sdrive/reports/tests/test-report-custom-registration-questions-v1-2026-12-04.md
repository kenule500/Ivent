# Test Report: Custom Registration Questions (v1)

## 1. Summary
- **Date:** 2026-12-04
- **Feature:** custom-registration-questions
- **Version:** v1
- **Total ACs:** 17
- **Tested ACs:** 17
- **Coverage:** 100%
- **Tests Passed:** 50/50
- **Exit code:** 0
- **Evidence:** `.sdrive/governance/custom-registration-questions/v1/test-evidence.json` (commit `7b2b801`, branch `feature/custom-registration-questions`)

## 2. AC → Test Mapping
| AC ID | Test ID | File | Status |
|-------|---------|------|--------|
| AC-001 | TEST-010, TEST-039 | test/custom-registration-questions/question-management.test.ts, question-builder.test.tsx | ✅ Pass |
| AC-002 | TEST-004 | test/custom-registration-questions/question-management.test.ts | ✅ Pass |
| AC-003 | TEST-005, TEST-012, TEST-013, TEST-040 | question-management.test.ts, registration-questions-domain.test.ts, question-builder.test.tsx | ✅ Pass |
| AC-004 | TEST-006 | test/custom-registration-questions/question-management.test.ts | ✅ Pass |
| AC-005 | TEST-001, TEST-002, TEST-003, TEST-007, TEST-009, TEST-014, TEST-041 | question-management.test.ts, registration-questions-domain.test.ts, question-builder.test.tsx | ✅ Pass |
| AC-006 | TEST-035, TEST-049 | test/custom-registration-questions/register-modal.test.tsx | ✅ Pass |
| AC-007 | TEST-015, TEST-016, TEST-021, TEST-022, TEST-036, TEST-037, TEST-050 | registration-questions-domain.test.ts, registration-backend.test.ts, register-modal.test.tsx | ✅ Pass |
| AC-008 | TEST-017, TEST-023 | registration-questions-domain.test.ts, registration-backend.test.ts | ✅ Pass |
| AC-009 | TEST-024, TEST-038 | registration-backend.test.ts, register-modal.test.tsx | ✅ Pass |
| AC-010 | TEST-025, TEST-026 | test/custom-registration-questions/registration-backend.test.ts | ✅ Pass |
| AC-011 | TEST-044, TEST-045 | test/custom-registration-questions/answers-and-exports.test.tsx | ✅ Pass |
| AC-012 | TEST-018, TEST-030, TEST-031, TEST-046 | registration-questions-domain.test.ts, admin-export.test.ts, answers-and-exports.test.tsx | ✅ Pass |
| AC-013 | TEST-019, TEST-032, TEST-047 | registration-questions-domain.test.ts, admin-export.test.ts, answers-and-exports.test.tsx | ✅ Pass |
| AC-014 | TEST-027, TEST-033 | registration-backend.test.ts, admin-export.test.ts | ✅ Pass |
| AC-015 | TEST-020, TEST-028, TEST-034, TEST-048 | registration-questions-domain.test.ts, registration-backend.test.ts, admin-export.test.ts, answers-and-exports.test.tsx | ✅ Pass |
| AC-016 | TEST-008, TEST-011, TEST-029 | question-management.test.ts, registration-backend.test.ts | ✅ Pass |
| AC-017 | TEST-042, TEST-043 | test/custom-registration-questions/question-builder.test.tsx | ✅ Pass |

All 50 tests in the seven feature files pass; no test is skipped and no focused test marker is present.

## 3. Failures
| Test | Reason | Blocking |
|------|--------|----------|
| None | — | No |

## 4. Notes
- The initial keyboard pass failed AC-017 because validation errors did not move focus. The builder now focuses the first invalid field; TEST-043 covers the repaired behaviour.
- Public answer rendering is proven by TEST-044 and TEST-045 (AC-011). Organizer CSV columns and formula neutralisation are proven by TEST-046 and TEST-047 (AC-012/AC-013). Historical option text is proven by TEST-048 (AC-015).
- Full feature suite: 50 passed, 0 failed, 0 skipped across 7 files in 66.0s (`node .sdrive/reports/tests/run-feature-evidence.js custom-registration-questions`).
- `npx tsc --noEmit` — exit 0.
- `npx eslint` on every changed source and test file — exit 0.
- `npx sdrive verify custom-registration-questions` — WARN: 0 missing, 32 matched, 47 pre-existing files outside this feature's plan scope. No required file is missing.
- No secrets, external services, or new environment variables are used by the feature test suite.
- No automated browser/Cypress/Playwright run is configured for this repository; the UI criteria were exercised with jsdom and Testing Library.
