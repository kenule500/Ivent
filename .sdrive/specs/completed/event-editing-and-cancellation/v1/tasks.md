# Tasks - Edit, Cancel, and Reschedule a Published Event (BP-009)

Six phases. Each task is written to be verifiable on its own; the acceptance suite (T6.1) is what closes the loop against the spec.

## Phase P1 - Data and access model

- [x] **T1.1** Extend the events schema with `status`, `cancelledAt`, `cancelledBy`, and an additive `by_status_startDate` index. *Optional fields keep every existing row valid, so no backfill is needed.* (FR-006, FR-008, NFR-004)
- [x] **T1.2** Add `edit_event` and `cancel_event` to the event access resolver. *Owner gains both, co-organizer gains edit only, check-in staff gains neither.* (FR-001, FR-006, FR-007)
- [x] **T1.3** Extend the audit action union with `event.updated`, `event.cancelled`, and `event.reinstated`. (FR-016)

## Phase P2 - Event mutation surface

- [x] **T2.1** Extract the create-event field validation into a shared helper. *Country, currency, physical-location, sponsor, and date-order rules must run identically on both paths.* (FR-004)
- [x] **T2.2** Implement `updateEvent` with the editable subset, explicit protected-field rejection, and a stable slug. (FR-001, FR-002, FR-003, FR-005, NFR-001, NFR-005)
- [x] **T2.3** Write the audit row from the changed-field diff. *Field names plus before/after values for dates only.* (FR-016, NFR-003)
- [x] **T2.4** Implement `cancelEvent` and `reinstateEvent` as owner-only, idempotent transitions. *Both refuse an event that has ended.* (FR-006, FR-007)

## Phase P3 - Read paths and registration guards

- [x] **T3.1** Exclude cancelled events from every discovery listing and from title search. (FR-008)
- [x] **T3.2** Keep the public event page resolvable with a cancellation notice. (FR-008)
- [x] **T3.3** Refuse registration on a cancelled event without touching `registrationCount`; keep check-in working. (FR-009, FR-015)

## Phase P4 - Attendee notifications

- [x] **T4.1** Add `reschedule_notice` and `event_cancelled` templates. *The cancellation is transactional; the reschedule honours the opt-out flag.* (FR-012, FR-013, NFR-006)
- [x] **T4.2** Schedule one dispatch per confirmed registration after the event write, only on a date change or a cancellation, capped at 500. (FR-010, FR-011, NFR-002)
- [x] **T4.3** Add the notice sweep for fan-out beyond the bound. (FR-012, NFR-002)
- [x] **T4.4** Make delivery failure non-fatal and report notified and failed counts to the organizer. (FR-014)

## Phase P5 - Organizer surface

- [x] **T5.1** Build the event edit dialog over the shared UI primitives. *Dark-first, keyboard reachable, with loading and error states.* (FR-001)
- [x] **T5.2** Add edit, cancel, and reinstate actions plus the cancelled banner to the event dashboard. *Actions render from the resolved capabilities, never from a role literal in the client.* (FR-001, FR-006, FR-007)

## Phase P6 - Verification

- [x] **T6.1** Write the convex-test acceptance suite covering AC-001 to AC-016 through the real resolver, mutations, and email log. (FR-001 to FR-016)
- [x] **T6.2** Type-check, lint, and run the full suite on the feature branch. (NFR-005, NFR-007)
