---
status: FAIL
feature: custom-registration-questions
version: v1
commit: 7b2b801603448998b6c516e5425a2bb8004a64ed
branch: feature/custom-registration-questions
base: main
reviewedBy: Developer
reviewedAt: 2026-12-04T01:39:12.909Z
coverage: 100
evidence: .sdrive/governance/custom-registration-questions/v1/test-evidence.json
---

# Review Report: Custom registration questions with per-question CSV columns (v1)

## 1. Audit Summary

- **Status:** FAIL
- **Date:** 2026-12-04
- **Reviewer:** Developer (independence not established: no feature assignee is recorded)
- **Version:** v1
- **Commit:** 7b2b801603448998b6c516e5425a2bb8004a64ed
- **Branch / base:** `feature/custom-registration-questions` / `main`

The feature is substantially implemented and all 50 feature tests pass, but the review fails because the implementation does not fully satisfy AC-003 or AC-012, the user-facing change has no README/CHANGELOG update, and the production dependency graph carries two high-severity advisories. This review did not modify application source.

## 2. Evidence

- **Test evidence:** `.sdrive/governance/custom-registration-questions/v1/test-evidence.json` — exit code 0, 50 passed, 0 failed, 0 skipped, commit `7b2b801` = HEAD.
- **Test report:** `.sdrive/reports/tests/test-report-custom-registration-questions-v1-2026-12-04.md` — 17/17 ACs, 50/50 tests, 66.0s.
- **Verification:** `.sdrive/governance/custom-registration-questions/v1/verification.json` — status WARN, 32 matched, 0 missing, 47 extra, no blockers.
- **Audit chain:** `.sdrive/audit-log.json` — `sdrive audit:verify` exit 0, 130 hashed events verified.
- **CI:** not verified; the repository has no CI workflow for `HEAD`.

## 3. Criteria Check

- [ ] **Spec Convergence:** FAIL — AC-003 and AC-012 are not fully satisfied.
- [ ] **Task Completion:** FAIL — the 15 original tasks are complete, but remediation tasks T6.1–T6.4 are pending (15/19 complete).
- [ ] **Traceability:** FAIL — 25 rows, 23 complete and 2 in progress (FR-004/AC-003 and FR-011/AC-012); every AC still has at least one linked test.
- [x] **Coverage:** 100% (17/17 ACs tested, 50/50 tests passing).
- [x] **Test Report:** Current and versioned at the reviewed commit.
- [x] **Test Evidence:** Valid, exit 0, 50/50 at commit `7b2b801`.
- [ ] **Change Scope:** WARN — 43 files: 16 implementation, 8 test/support, 19 specs/governance artifacts including three workflow-state backups. No unrelated source and no other-feature commit. The tree was dirty at audit start only with five generated evidence/report/audit artifacts that are committed with this review.
- [ ] **Test Quality:** FAIL — no focused or skipped tests and every test carries an AC ID, but TEST-012 only exercises U+0007 and no test asserts global active-first ordering for multi-event admin exports.
- [x] **Code Quality:** PASS — `npx tsc --noEmit` exit 0; `npx eslint` exit 0 with 0 errors and 14 pre-existing warnings. No new `any`, `dangerouslySetInnerHTML`, or unauthenticated data path.
- [ ] **Security:** FAIL — no secrets found, but `npm audit --omit=dev` reports 2 high and 1 moderate production advisories; the CON-51x baseline controls themselves pass.
- [x] **Testing:** PASS — 50/50 feature tests and full `npm test` exit 0.
- [ ] **Documentation:** FAIL — README and CHANGELOG have no custom-question entries for a user-facing builder, public form, answer display, and CSV columns.
- [x] **NFR Evidence:** PASS — NFR-008 and NFR-009 are behavioural and covered by the 50 tests; the spec declares no numeric performance or SEO target, so SEO is not applicable and no separate performance report was required.
- [ ] **Definition of Done:** FAIL — two ACs, documentation, vulnerability remediation, and independent review remain outstanding.
- [x] **Spec-to-Code Verification:** PASS — `sdrive verify custom-registration-questions` WARN, 0 missing, 32 matched, 47 pre-existing extras.
- [ ] **CI:** NOT VERIFIED — no workflow is configured.
- [x] **Permission:** PASS — `Developer` is an admin and may run `/sdrive:review`.
- [ ] **Reviewer Independence:** WARN — no assignee is recorded, so independence cannot be established; the verdict is FAIL, so nothing is self-approved.

## 4. Change Scope

- **Files changed:** 43
- **Planned files changed:** 40 (feature implementation, tests, specs, and expected governance artifacts)
- **Unplanned files:** 3 generated `.sdrive/.backups/workflow-state.*.json` snapshots; no unplanned application source.
- **Other-feature commits:** none
- **Working tree:** at audit start only generated evidence/report/audit artifacts were dirty; the source tree was clean. This review adds `review.md`, `review.json`, the P6 remediation tasks, and two traceability status updates before committing the artifacts.

## 5. Issues Found

| Severity | Issue | Location | AC | Fix Required | Fix with |
|----------|-------|----------|----|--------------|----------|
| High | Labels and option values reject C0 controls and line separators, but U+0009 (tab) and U+0080–U+009F (C1 controls, including U+0085 NEL) still pass. AC-003 requires every line break and control character to be rejected, and TEST-012 covers only U+0007. | `lib/registrationQuestions.ts:41,116-131`; `test/custom-registration-questions/registration-questions-domain.test.ts:18` | AC-003 | Yes | `/sdrive:apply custom-registration-questions` |
| High | The admin registrations export appends columns per event, so a multi-event file puts archived columns for one event between the active columns of another and orders archived columns by event instead of globally by archival time. AC-012 requires all active question columns first, then archived columns in archival order. TEST-031 has no archived question across events. | `convex/exports.ts:312-327` | AC-012 | Yes | `/sdrive:apply custom-registration-questions` |
| Medium | No README or CHANGELOG update describes the new organizer builder, public answer fields, attendee answer display, or dynamic CSV columns. | `README.md`; `CHANGELOG.md` | (DoD documentation) | Yes | `/sdrive:apply custom-registration-questions` |
| High | Production dependencies carry two high-severity advisories: `ws` 8.0.0–8.22.2 (unbounded automatic pong responses), including the path reached through `convex`; `next` 16.0.0–16.4.4 adds one moderate advisory. This is pre-existing in `main` (BP-007 changes no dependency file), but the Security criterion cannot pass while high advisories remain. | `package-lock.json` | (security baseline) | Yes | `/sdrive:secure custom-registration-questions` |

## 6. Recommendations

- Add a regression test that passes tab and representative C1 controls (U+0080, U+0085, U+009F) through both label and option validation, not only U+0007.
- Add a multi-event admin export test with one archived question per event and assert that every active header precedes every archived header.
- When documenting the feature, state that checkbox answers are joined with `; ` for human-readable CSV output rather than encoded losslessly as multiple values (EC-015).
- Re-run the full suite, typecheck, and lint after remediation; the current 50 tests do not cover the two failing behaviours.

## 7. Security & Performance

| Area | Status | Reason / measurement |
|------|--------|----------------------|
| Security — secrets | pass | clean; fallback scan of all 43 changed files found no secret, token, or new `.env*` file. |
| Security — dependencies | fail | `npm audit --omit=dev`: 2 high (`ws`, including via `convex`) and 1 moderate (`next`), 0 critical. Pre-existing versus `main`. |
| Security — CON-51x baseline | pass | `secureQuery`/`secureMutation` enforce Clerk identity; `edit_event`, `view_registrations`, and `export_csv` are enforced server-side; write and registration rate limits are configured; Convex validators are present; React escapes question text; no new environment variables. |
| Performance | pass | NFR-008: one event+questions query and capped 10 active/50 total questions are asserted; worst-case 10-answer payload tested. No numeric performance target is declared for this feature. |
| Accessibility / SEO | pass | NFR-009: accessible names, `fieldset`/`legend`, `aria-describedby`, visible focus, and 360px dark-layout assertions pass. No SEO target for this feature. |

## 8. AC Review

| AC | Result | Evidence and note |
|----|--------|-------------------|
| AC-001 | PASS | Add form submits normalized values and clears; builder tests pass. |
| AC-002 | PASS | Authenticated `edit_event` mutations and denied paths pass. |
| AC-003 | FAIL | Blank, length, case-insensitive duplicate, line break, choice-count, and 10/50 limits pass, but tab and C1 controls are accepted. |
| AC-004 | PASS | Type lock after answers and label/help/required edits pass. |
| AC-005 | PASS | Archive/restore, uniqueness including archived labels, and 10/50 caps pass. |
| AC-006 | PASS | Public page renders active questions, text is inert, and 360px/dark assertions pass. |
| AC-007 | PASS | Required, text, select, checkbox, unknown, archived, duplicate, and malformed IDs reject with no registration; limits pass. |
| AC-008 | PASS | Only non-empty answers are stored; checkbox values are trimmed and de-duplicated. |
| AC-009 | PASS | No-question registrations omit `answers`; no placeholder CSV column. |
| AC-010 | PASS | Organizer answers require `view_registrations`; attendee and check-in projections omit answers. |
| AC-011 | PASS | Attendee card shows ordered answered pairs and omits blanks; check-in projection stays answer-free. |
| AC-012 | FAIL | Single-event active-first order passes, but multi-event admin export puts archived columns before other events' active columns. |
| AC-013 | PASS | Shared CSV helper quotes, doubles, and neutralizes formula/tab/CR/LF values in both exports. |
| AC-014 | PASS | Anonymous and unauthorized admin export are rejected; `export_csv` and rate limits apply. |
| AC-015 | PASS | Historical option text survives label/help edits and JSON answer snapshots. |
| AC-016 | PASS | Audit action union, admin logs, and write/registration rate limits pass. |
| AC-017 | PASS | Every control has an accessible name; validation focuses the first invalid field; TEST-042/TEST-043 pass. |

## 9. NFR Review

| NFR | Result | Evidence |
|-----|--------|----------|
| NFR-001 | PASS | `secureQuery`/`secureMutation` and `requireAdmin` are used; no client-supplied identity. |
| NFR-002 | PASS | Authorization enforced in Convex; check-in projection has no answers. |
| NFR-003 | PASS | 20/min question writes and 10/min registrations; over-limit paths persist nothing. |
| NFR-004 | FAIL | Convex validators and mirrored client rules exist, but AC-003 control-character rejection is incomplete. |
| NFR-005 | PASS | React text rendering; no `dangerouslySetInnerHTML`; shared CSV escaping and neutralization. |
| NFR-006 | PASS | No new env vars, secrets, tokens, or `.env*` files. |
| NFR-007 | PASS | Existing HTTPS deployment unchanged; no new transport configuration. |
| NFR-008 | PASS | Event+questions load in one query; 10 active/50 total caps enforced; worst-case 10-answer payload tested. |
| NFR-009 | PASS | Programmatic labels, `fieldset`/`legend`, `aria-describedby`, `aria-label`, visible focus, and 360px dark checks pass. |
| NFR-010 | PASS | Question IDs and stored answer values are immutable; archival and edits preserve historical answers. |

## 10. Test Quality

- **Command:** `node .sdrive/reports/tests/run-feature-evidence.js custom-registration-questions`
- **Result:** 50 passed, 0 failed, 0 skipped across 7 test files; exit code 0; 66.0s.
- **Scan:** no `.only`, `xit`, `test.skip`, `it.skip`, `describe.only`, `test.todo`, or empty assertions.
- **AC IDs:** every test name carries an AC ID.
- **Gaps:** TEST-012 covers only U+0007, not tab or C1 controls; no admin-export test combines multiple events with archived questions and asserts global column order. These gaps are why a green suite does not prove AC-003 or AC-012.
- **Limitation:** UI checks run in jsdom; no automated browser, axe, or Lighthouse run exists for this feature.

## 11. Coverage

- **AC coverage:** 17/17 = 100%.
- **Test execution:** 50/50 passed.
- **Traceability:** every AC has at least one linked test ID and every linked test ID exists in the feature test files.
- **Caveat:** 100% here means every AC has passing test evidence; it does not mean every AC is correctly implemented. AC-003 and AC-012 are incorrectly implemented and their tests under-assert the spec.

## 12. Definition of Done

- [x] Permission check passed for review.
- [x] Constitution read.
- [x] Current version, branch, base, and HEAD recorded.
- [ ] Working tree clean at audit start — generated evidence/report artifacts were dirty and are committed with this review.
- [x] All SpecDrive and governance files read from the current version folder.
- [x] `sdrive check`, `sdrive validate`, `sdrive verify`, and `sdrive audit:verify` read as structured output.
- [x] Test evidence exists with exit code 0, 0 failures, and commit = HEAD.
- [x] Secrets scan clean.
- [x] Feature tests and repository-wide tests pass.
- [x] Typecheck and lint pass.
- [ ] All 17 ACs pass — AC-003 and AC-012 fail.
- [ ] No high-severity production advisories — two high advisories remain.
- [ ] README/CHANGELOG updated for the user-facing change.
- [ ] Independent reviewer established — no assignee is recorded; the FAIL verdict is not a self-approval.
- [ ] CI green or explicitly recorded as not verified — no CI workflow exists.
- [ ] Fix tasks completed and re-tested — T6.1–T6.4 are pending.

## 13. Spec-to-Code Verification

- `sdrive verify custom-registration-questions` — status WARN, 32 matched, 0 missing, 47 extra, no blockers.
- The 47 extras are pre-existing files outside this feature's plan scope; no required feature file is missing.

## 14. Handoff

The feature is **not ready for archive**. Remediate in this order:

1. `/sdrive:apply custom-registration-questions` — fix T6.1–T6.3 and add the missing tests.
2. `/sdrive:secure custom-registration-questions` — resolve T6.4 or record a human-approved security exception.
3. `sdrive test custom-registration-questions` — regenerate evidence at the new HEAD.
4. `/sdrive:review custom-registration-questions` — independent re-review, round 2 of 3.

Remediation tasks live in Phase P6 of `tasks.md` and `tasks.json`. No application source, test, plan, or spec was edited by this review.
