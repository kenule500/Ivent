# Test Report — Event Editing and Cancellation (v1)

- **Feature:** event-editing-and-cancellation
- **Product item:** BP-009
- **Date:** 2026-12-03
- **Branch:** feature/event-editing-and-cancellation
- **Commit under test:** e91e1bb (plus recorded evidence commit)
- **Framework:** Vitest 3.2.7 + Testing Library + convex-test
- **Environment:** Windows, Node.js, local Convex test runtime, no live Mailtrap key
- **Technique:** risk-based, requirement-driven black/white-box testing

## Scope

Acceptance criteria AC-001 through AC-016 and functional requirements FR-001 through FR-016,
with regression coverage for the existing lifecycle email pipeline, event discovery,
registration, dashboard, and team-role suites.

## Execution summary

| Suite | Files | Tests | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: | ---: |
| Feature suite (`test/event-editing-and-cancellation`) | 3 | 31 | 31 | 0 | 0 |
| Full repository suite | 80 | 355 | 355 | 0 | 0 |

Commands:

```bash
npx sdrive verify event-editing-and-cancellation
npx sdrive test --cmd "node .sdrive/reports/tests/run-feature-evidence.js event-editing-and-cancellation" event-editing-and-cancellation
npx vitest run --maxWorkers=2
npx tsc --noEmit
npx eslint . --quiet
```

Recorded evidence: `.sdrive/governance/event-editing-and-cancellation/v1/test-evidence.json`
(commit e91e1bb, 31 passed, 0 failed, 0 skipped).

## Acceptance-criteria results

| AC | Behaviour exercised | Result | Test evidence |
| --- | --- | --- | --- |
| AC-001 | An owner or co-organizer edit persists editable fields, refreshes `updatedAt`, and is audited; date and capacity invariants hold. | Pass | TEST-001, TEST-004, TEST-005 |
| AC-002 | A title change keeps the original slug, and protected fields cannot be edited. | Pass | TEST-002 |
| AC-003 | Non-members and check-in staff are denied with the shared denial string and nothing is written. | Pass | TEST-003 |
| AC-004 | Changing a date schedules exactly one reschedule notice per confirmed registration. | Pass | TEST-006 |
| AC-005 | Cosmetic-only edits schedule no notification. | Pass | TEST-007 |
| AC-006 | An opted-out attendee receives no reschedule notice while the edit still succeeds. | Pass | TEST-021 |
| AC-007 | A failed cancellation send is recorded as failed while the event stays cancelled. | Pass | TEST-013 |
| AC-008 | Re-applying an identical edit changes nothing and schedules no second notice. | Pass | TEST-020 |
| AC-009 | Cancelling marks the event cancelled, records `cancelledAt`, retains registrations, and writes the audit row; a past event is refused. | Pass | TEST-008, TEST-010 |
| AC-010 | A cancelled event still resolves at its original slug with cancelled status and is excluded from public browsing lists. | Pass | TEST-012 |
| AC-011 | A new registration on a cancelled event is refused and the count is unchanged. | Pass | TEST-019 |
| AC-012 | Exactly one cancellation notice is scheduled per confirmed registration; repeat cancellation schedules no second notice. | Pass | TEST-008, TEST-009, TEST-014 |
| AC-013 | A co-organizer and a check-in member cannot cancel. | Pass | TEST-008, TEST-015 |
| AC-014 | Check-in still works for a cancelled event. | Pass | TEST-016 |
| AC-015 | Reinstatement publishes the event again, reopens registration, clears cancellation, is audited, and supersedes any pending cancellation notice. | Pass | TEST-011, TEST-017 |
| AC-016 | The audit row names the editor, event, changed fields, and date before/after values without attendee personal data. | Pass | TEST-018 |

## Test inventory

| Test ID | File | Behaviour |
| --- | --- | --- |
| TEST-001 | edit.test.ts | Owner edits title and description; audit row written. |
| TEST-002 | edit.test.ts | Slug is stable; protected fields are rejected. |
| TEST-003 | edit.test.ts | Check-in, non-member, and anonymous callers are denied. |
| TEST-004 | edit.test.ts | Past start and end-before-start edits are refused without writes. |
| TEST-005 | edit.test.ts | Capacity floor enforced; raising capacity succeeds. |
| TEST-006 | edit.test.ts | Date change schedules one reschedule notice per confirmed attendee. |
| TEST-007 | edit.test.ts | Cosmetic edit schedules no notice. |
| TEST-008 | cancellation.test.ts | Cancellation retains row, registrations, and audit; repeat/denial variants. |
| TEST-009 | cancellation.test.ts | Transactional cancellation notice reaches confirmed and opted-out attendees only. |
| TEST-010 | cancellation.test.ts | Cancelling an ended event is refused. |
| TEST-011 | cancellation.test.ts | Reinstatement restores published status and is a no-op when already published. |
| TEST-012 | cancellation.test.ts | Cancelled event resolves by slug and leaves public lists. |
| TEST-013 | cancellation.test.ts | Failed cancellation send does not roll back the cancellation. |
| TEST-014 | cancellation-rules.test.ts | Cancelling twice schedules no second notice. |
| TEST-015 | cancellation-rules.test.ts | Co-organizer cannot cancel. |
| TEST-016 | cancellation-rules.test.ts | Door staff can check in an attendee after cancellation. |
| TEST-017 | cancellation-rules.test.ts | Reinstatement reopens registration, is audited, and supersedes a stale notice. |
| TEST-018 | cancellation-rules.test.ts | Audit metadata is minimal and PII-free. |
| TEST-019 | cancellation-rules.test.ts | Registration on a cancelled event fails without changing the count. |
| TEST-020 | edit.test.ts | Identical edit is an idempotent no-op. |
| TEST-021 | cancellation.test.ts | Opt-out suppresses the reschedule notice only. |

## Coverage

- All 16 acceptance criteria have at least one passing test.
- All 16 functional requirements trace to passing tests in `traceability.json`.
- New production modules `convex/eventEditing.ts`, `convex/eventFields.ts`, and the
  lifecycle template/revision guard are exercised through the public Convex API.
- Regression suites for lifecycle dispatch, dashboard, team access, explore, search,
  registration, and check-in pass unchanged.

## Risks and limitations

- No live Mailtrap credentials are available locally or in CI. The failure path is
  tested deliberately; successful provider delivery is verified only by unit-level
  dispatch behaviour.
- AC-010 is asserted at the public query/page-data boundary (slug resolves with
  `status: "cancelled"`), not through a rendered browser assertion of the notice copy.
- Two consecutive full-suite runs showed one intermittent resource-contention failure
  in unrelated jsdom suites; the affected files pass when re-run in isolation, and the
  feature suite is stable across repeated runs.