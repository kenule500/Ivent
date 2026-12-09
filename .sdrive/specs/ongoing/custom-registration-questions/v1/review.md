---
status: PASS
feature: custom-registration-questions
version: v1
commit: bffc937d870937a7aff7b49a455123269126b2f2
branch: feature/custom-registration-questions
base: main
reviewedBy: Developer
reviewedAt: 2026-12-09T23:45:50.769Z
coverage: 100
evidence: .sdrive/governance/custom-registration-questions/v1/test-evidence.json
---

# Review Report: Custom registration questions with per-question CSV columns (v1)

## 1. Audit Summary

- **Status:** PASS
- **Date:** 2026-12-09
- **Reviewer:** Developer (independence not established: no feature assignee is recorded)
- **Version:** v1
- **Commit:** bffc937d870937a7aff7b49a455123269126b2f2
- **Branch / base:** `feature/custom-registration-questions` / `main`

All prior blocking findings are closed. The production dependency graph is clean after
`convex@1.51.2` and `next@16.5.1`; T6.4 is complete. `registerForEvent` now uses a
one-minute fixed window at 10 submissions per minute, and TEST-053 proves both the
over-limit rejection and the window reset. The full suite is green at 408/408.

This review did not modify application source, tests, plan, or specification.

## 2. Evidence

- **Test evidence:** `.sdrive/governance/custom-registration-questions/v1/test-evidence.json` — exit 0, **53 passed**, 0 failed, 0 skipped, commit `c488c7d` = HEAD, branch `feature/custom-registration-questions`, output hash `sha256:f68f065f155bb6405336cac000b9f27dd2b315af4c3924a7de054d383e041b61`.
- **Test report:** `.sdrive/reports/tests/test-report-custom-registration-questions-v1-2026-12-09.md` — 17/17 ACs, 53/53 feature tests, one-minute window coverage.
- **Verification:** `.sdrive/governance/custom-registration-questions/v1/verification.json` — status WARN, 32 matched, 0 missing, 47 extra, no blockers.
- **Audit chain:** `.sdrive/audit-log.json` — `sdrive audit:verify` exit 0, 134 hashed events verified.
- **Full suite:** 87 files, **408/408 tests passed**, 0 failed, 0 skipped.
- **Production audit:** `npm audit --omit=dev` exit 0, **0 vulnerabilities**.
- **Full audit:** 19 dev-only entries — 3 critical, 6 high, 10 moderate — in Vitest and Lighthouse tooling; none is shipped in the application runtime.
- **Security report:** `.sdrive/reports/security/security-audit-custom-registration-questions-v1-2026-12-09.md`.
- **CI:** not verified; the repository has no CI workflow for HEAD.

## 3. Criteria Check

- [x] **Spec Convergence:** PASS — all 17 ACs pass and every scoped NFR is satisfied.
- [x] **Task Completion:** PASS — 19/19 tasks complete, including T6.4.
- [x] **Traceability:** PASS — 25/25 rows complete; 17/17 ACs and all 53 test IDs resolve to evidence.
- [x] **Coverage:** 100% (17/17 ACs tested, 53/53 feature tests passing).
- [x] **Test Report:** Current and versioned at the reviewed commit.
- [x] **Test Evidence:** Valid, exit 0, 53/53 at commit `c488c7d` = HEAD.
- [ ] **Change Scope:** WARN — 51 files across implementation, tests, documentation, and lifecycle artifacts. No unrelated source change; review/test evidence remains intentionally uncommitted so the commit binding stays valid.
- [x] **Test Quality:** PASS — all 53 tests carry AC and TEST IDs; no focused, skipped, or todo test. TEST-053 fails when the window is reverted to 60 minutes.
- [x] **Code Quality:** PASS — `npx tsc --noEmit` exit 0; `npm run lint` exit 0 with 0 errors and 29 pre-existing warnings; no new `any` or `dangerouslySetInnerHTML`.
- [x] **Security:** PASS — no secret patterns; production dependency audit clean; CON-511, CON-512, CON-514, CON-515, CON-517, and CON-519 controls pass. Dev-only advisories are recorded as residual risk.
- [x] **Testing:** PASS — feature suite 53/53 and full suite 408/408, both green.
- [x] **Documentation:** PASS — README and CHANGELOG describe the builder, public form, attendee answers, checkbox joining, and dynamic CSV columns.
- [x] **NFR Evidence:** PASS — NFR-003 is implemented at 10/minute and covered by TEST-053; NFR-008 and NFR-009 remain covered.
- [x] **Definition of Done:** PASS — implementation, tests, traceability, security remediation, and documentation are complete.
- [x] **Spec-to-Code Verification:** PASS — `sdrive verify` WARN: 0 missing, 32 matched, 47 pre-existing extras; no required file is absent.
- [ ] **CI:** not verified — no CI workflow exists.
- [x] **Permission:** PASS — Developer (admin) is allowed to run `/sdrive:review`.
- [ ] **Reviewer Independence:** WARN — no feature assignee is recorded, so independence cannot be established; this is not a self-approval by a named assignee.

## 4. Change Scope

- **Files changed:** 51 from `main` to `c488c7d`.
- **Planned files changed:** all planned components and endpoints are present.
- **Unplanned files:** none in application source.
- **Other-feature commits:** none.
- **Working tree:** dirty only with generated review, evidence, audit, and handoff artifacts; application and test source are clean.
- **Dependency change:** `convex` 1.41.0 → 1.51.2, `next` 16.4.3 → 16.5.1, `ws` resolved to 8.23.1.

## 5. Issues Found

No finding requires a fix.

| Severity | Issue | Location | AC | Fix Required |
|----------|-------|----------|----|--------------|
| Low (residual) | Full-tree audit still includes 19 dev-only advisories in test/Lighthouse tooling; production runtime is clean. | package-lock.json | — | No |
| Info | No CI workflow runs the 408-test suite or dependency audit remotely. | .github/workflows | — | No |

## 6. Recommendations

- Add a CI workflow that runs `npm test`, `tsc --noEmit`, lint, and `npm audit --omit=dev` on the feature branch.
- Revisit the dev-only Vitest/Lighthouse advisories when upstream fixes are available; they do not affect the deployed bundle.
- Record a feature assignee on future proposals so reviewer independence is explicit.

## 7. Security & Performance

| Area | Status | Reason / measurement |
|------|--------|----------------------|
| Authentication | PASS | Every Convex handler resolves a Clerk identity through `secureQuery`/`secureMutation`. |
| Authorization | PASS | `edit_event`, `view_registrations`, and `export_csv` are enforced server-side; cross-event access is rejected. |
| Input validation | PASS | Convex validators and shared domain rules reject blank, overlong, invalid, duplicate, and control-character input; TEST-051 covers boundary controls. |
| Output escaping | PASS | React text rendering; no `dangerouslySetInnerHTML`; CSV output uses the shared quote/neutralize helper. |
| Rate limiting | PASS | Question writes are 20/minute; registration submissions are 10/minute. TEST-053 proves the over-limit path and 60-second reset. |
| Secrets | PASS | No secret patterns in the feature diff; no new environment variables or credential files. |
| Dependencies | PASS | Production audit 0 vulnerabilities; dev-only advisories disclosed above. |
| Performance | PASS | NFR-008 and NFR-009 are behavioural and covered; no numeric load target is declared. No separate load/Lighthouse run exists. |

## 8. Governance

- Specification and planning gates remain approved.
- Implementation gate was approved before this review.
- Review gate is pending this report's sign-off.
- No merge, branch deletion, lifecycle move, or archive was performed.

## 9. Files Reviewed

Application: `convex/registrationQuestions.ts`, `convex/registrations.ts`, `convex/rateLimiter.ts`,
`convex/exports.ts`, `convex/events.ts`, `convex/helpers.ts`, `convex/audit.ts`,
`convex/schema.ts`, `lib/registrationQuestions.ts`, `lib/csv.ts`,
`components/event-edit/registration-questions-builder.tsx`, `components/event-edit/event-edit-dialog.tsx`,
`app/(public)/events/[slug]/_components/register-modal.tsx`,
`app/(main)/my-events/[eventId]/page.tsx`, `app/(main)/my-events/_components/attendee-card.tsx`.

Tests: seven files under `test/custom-registration-questions/`.

Governance: spec, plan, tasks, traceability, test evidence, test report, security report.

## 10. Verdict

**PASS.** The feature is cleared for archive. The next lifecycle action is
`/sdrive:archive custom-registration-questions`, which remains the user's decision.
