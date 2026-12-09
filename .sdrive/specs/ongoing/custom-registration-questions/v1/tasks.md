# Tasks - Custom registration questions with per-question CSV columns (BP-007)

Five phases. Each task is verifiable on its own; the acceptance suite closes the loop against the spec.

## Phase P1 - Data and shared question domain

- [x] **T1.1** Add optional `registrationQuestions` to events and optional `answers` to registrations in `convex/schema.ts`. *Optional fields keep every existing row valid.* (FR-001, FR-005, FR-006, FR-007, NFR-001, NFR-010)
- [x] **T1.2** Create `lib/registrationQuestions.ts` with types, constants, validation, public projection, answer normalization, cell rendering, and CSV column construction. (FR-002, FR-003, FR-004, FR-005, FR-006, FR-007, FR-008, FR-009, FR-010, FR-011, NFR-004, NFR-005, NFR-008, NFR-009, NFR-010)
- [x] **T1.3** Create `convex/registrationQuestions.ts` with `listForOrganizer`, `addQuestion`, `updateQuestion`, `reorderQuestions`, `archiveQuestion`, and `restoreQuestion`, using `edit_event` authorization and Convex validators. (FR-001, FR-002, FR-003, FR-004, FR-009, FR-010, FR-012, FR-013, NFR-003, NFR-007)
- [x] **T1.4** Extend the audit action union with `event.questions_updated` and add the `registrationQuestionWrite` rate-limit bucket. (FR-013, NFR-003)

## Phase P2 - Organizer builder

- [x] **T2.1** Create `components/event-edit/registration-questions-builder.tsx` with add, edit, reorder, archive, restore, and validation errors. (FR-001, FR-002, FR-003, FR-004, FR-009, FR-010, FR-012, NFR-009)
- [x] **T2.2** Embed the builder in `components/event-edit/event-edit-dialog.tsx` and gate it on the resolved `edit_event` capability. (FR-001, FR-009, FR-012, FR-014)
- [x] **T2.3** Wire builder queries and mutations into `app/(main)/my-events/[eventId]/page.tsx`. (FR-001, FR-012, FR-014)

## Phase P3 - Public registration

- [x] **T3.1** Add the active-question projection to `getEventBySlug` in `convex/events.ts`. (FR-005, NFR-008)
- [x] **T3.2** Update `register-modal.tsx` to render active questions, validate them, and submit answers. (FR-005, FR-006, FR-015, NFR-004, NFR-008, NFR-009)
- [x] **T3.3** Update `registerForEvent` to validate and persist answers before incrementing the count, and keep `toCheckInView` answer-free. (FR-006, FR-007, FR-008, NFR-001, NFR-002, NFR-004)

## Phase P4 - Attendee answers and CSV

- [x] **T4.1** Render stored answers in `attendee-card.tsx` using question labels from the event. (FR-011, NFR-002)
- [x] **T4.2** Add dynamic question columns to the organizer CSV export in `app/(main)/my-events/[eventId]/page.tsx`. (FR-011, NFR-005)
- [x] **T4.3** Append dynamic question columns to `convex/exports.ts` for registrations. (FR-011, NFR-005)

## Phase P5 - Hardening and verification

- [x] **T5.1** Add accessibility refinements: labels, errors, focus, and keyboard reorder in builder and public form. (FR-002, FR-014, NFR-009)
- [x] **T5.2** Run type-check, lint, and the SpecDrive governance verify command; record results. (NFR-005, NFR-006, NFR-007)

## Phase P6 - Review remediation

- [ ] **T6.1** Reject every control character in question labels and option values, including tab and the C1 range, and add tests for each rejected class. (FR-004, NFR-004, NFR-009) — AC-003
- [ ] **T6.2** Order admin registration export question columns globally: every active question in position order, then every archived question in archival order across events. (FR-011, NFR-005) — AC-012
- [x] **T6.3** Document custom registration questions in README and CHANGELOG for the user-facing builder, public form, answer display, and CSV columns. (FR-001, FR-011, NFR-009)
- [ ] **T6.4** Clear the high-severity production dependency advisories (`ws` via `convex`, and the Next.js set) or record a human-approved security exception. (NFR-001, NFR-007)

