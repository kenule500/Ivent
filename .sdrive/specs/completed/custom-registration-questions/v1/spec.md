---
title: Custom registration questions with per-question CSV columns
status: backlog
version: v1
created: 2026-12-03
updated: 2026-12-03
---

# Custom registration questions with per-question CSV columns

## Overview

- **Problem Statement**: Registration currently collects only attendee name and email. Organizers who need dietary requirements, session choices, association membership, or emergency details must chase attendees after the fact or maintain a parallel spreadsheet. The registration CSV is equally fixed, so even ad-hoc answers would not arrive in a usable column.
- **Proposed Solution**: Let owners and co-organizers define an ordered set of custom questions per event, with short text, long text, single-select, and checkbox-group answer types. Attendees answer active questions inside the existing registration modal. The server validates every answer against the event's current question configuration and stores the accepted values on the registration. Organizers see the answers in the attendee list, and both the organizer CSV and the admin registrations CSV gain one column per question.
- **Target Audience**: Event owners and co-organizers who need structured attendee information; attendees completing registration; admins who export registration data for support and reporting.
- **Assumptions**:
  - The confirmed feature name is `custom-registration-questions`; it targets Product Plan item BP-007 and merges into `main` from `feature/custom-registration-questions`.
  - Supported question types are short text, long text, single select, and checkbox group. Date, file upload, ranking, and payment questions are not supported.
  - An event has at most 10 active questions and at most 50 questions in total, including archived questions.
  - Question labels are 1-200 characters, help text is 0-300 characters, short-text answers are 1-200 characters, long-text answers are 1-2,000 characters, and select/checkbox questions have 2-20 options of 1-100 characters each.
  - Active question labels and option labels are unique per event, compared case-insensitively after trimming. Total question count includes archived questions.
  - Question and option text is plain text. Labels and option values are single-line and reject line breaks and control characters; long-text answers may contain line breaks.
  - Questions are embedded on the event document and answers are embedded on the registration document. No migration is required because both fields are optional for existing rows.
  - Question identifiers are server-generated UUID strings, stable for the life of the question and never supplied by the client.
  - Only active questions appear on the public form. Answers are captured once at registration and cannot be edited by the attendee afterwards.
  - Archived questions stop appearing on the public form but keep their stored answers, their position in the organizer's answer view, and their CSV column.
  - A question's type becomes immutable after its first stored answer. Label, help text, required flag, options, and order remain editable, subject to validation.
  - A required question added after existing registrations applies only to new registrations; it does not invalidate or retroactively mark existing registrations incomplete.
  - The organizer dashboard CSV and the admin registrations CSV are the only export surfaces affected. Organizer CSV generation may move to the shared CSV helper so both exports use identical escaping.
  - No new environment variables, secrets, external services, or HTTP headers are introduced.

## User Stories

### US-001: Configure custom registration questions
As an event owner or co-organizer, I want to define ordered custom questions for my event, so that I can collect the information my event actually needs.

**Acceptance Criteria:**
- AC-001: Given an organizer can edit an event, when they add, update, reorder, archive, or restore a custom question, then the event's question configuration is persisted, the organizer dashboard reflects the new state, and an audit entry records the operation without recording any attendee answer.
- AC-002: Given a signed-in user who is not an owner or co-organizer with `edit_event`, when they attempt to read or change the question configuration through Convex, then the mutation or query is rejected with the standard access-denied error and no data is changed.
- AC-003: Given a proposed question set, when a label or option is blank, over its length limit, duplicated case-insensitively within the event, contains a line break or control character, has fewer than two or more than twenty options, or would create more than ten active or fifty total questions, then the save is rejected with a field-level message and no partial question data is written.
- AC-004: Given a question has at least one stored answer, when an organizer tries to change its type, then the change is rejected and the stored question and answers are unchanged; label, help text, required flag, options, and order may still change.
- AC-005: Given a question is archived, when an attendee views or submits the public registration form, then the question is absent from the form and cannot be submitted as an answer; when the organizer views answers or exports CSV, then the archived question and its existing answers remain visible and present. Restoring archives appends the question to the end of the active order and is rejected while ten active questions already exist.
- AC-017: Given an organizer uses only a keyboard, when they add, edit, reorder, archive, or restore questions, then all controls are reachable in a logical tab order, every icon-only control has an accessible name, errors appear below the field, and focus moves to the first invalid field.

### US-002: Answer custom questions during registration
As an attendee, I want to answer the organizer's questions in the registration form, so that I can complete registration without leaving the page or following up by email.

**Acceptance Criteria:**
- AC-006: Given an event has active custom questions, when an attendee opens the registration modal, then the questions render in the organizer's order with the correct control for each type, required questions are marked, help text and selectable options are shown, and the form remains usable at a 360px viewport in the dark theme.
- AC-007: Given an attendee submits registration, when any required question is unanswered, a text answer is blank or over its limit, a select answer is not one of the current options, a required checkbox group has no selection, a checkbox value is not a current option, or the payload contains an unknown, archived, duplicated, or other-event question id, then registration is rejected with a field-level error and no registration or answer is written.
- AC-008: Given the submitted answers are valid, when registration succeeds, then the registration stores only non-empty answers keyed by question id, select and checkbox answers store the exact current option text, checkbox selections are de-duplicated, and the existing capacity, cancellation, ended-event, duplicate-registration, QR-code, and confirmation-email behaviour is unchanged.
- AC-009: Given an event has no custom questions, when an attendee registers, then the registration flow and stored document remain compatible with today's behaviour and no empty answers array or placeholder column is produced.
- AC-010: Given a registration exists, when any attendee, anonymous visitor, or check-in staff member reads the public event page, ticket, check-in card, or check-in query, then no custom answer value or answer-bearing field is returned; only users with `view_registrations` or an admin capability may read answers.

### US-003: Review and export answers
As an organizer or admin, I want attendee answers in the registration view and in CSV exports, so that I can prepare for the event and hand off a complete attendee list.

**Acceptance Criteria:**
- AC-011: Given an event has custom questions and registrations, when an organizer opens the event dashboard, then each attendee's answered questions appear with the current question label and the stored value in the configured question order; archived questions remain visible and unanswered questions are omitted from the card rather than shown as blank fields.
- AC-012: Given an organizer or admin exports registrations as CSV, when custom questions exist, then the file keeps all existing columns in their current order and appends one column per question after them: active questions first in position order, archived questions afterwards in archival order, with the question label as the header and an empty cell for a missing answer; checkbox selections are joined with `; ` inside one cell.
- AC-013: Given a question label or answer contains a comma, double quote, line break, leading `=`, `+`, `-`, `@`, tab, carriage return, or line feed, when either CSV export is generated, then the value is quoted and formula-neutralised by the shared CSV helper so it cannot execute as a spreadsheet formula or break column alignment.
- AC-014: Given a caller lacks `view_registrations` or `export_csv`, when they request answers or a registrations export, then the request is rejected and no answer data is returned; exports remain limited to 10,000 rows and the admin export remains rate-limited.

### US-004: Keep question changes and historical answers coherent
As an organizer, I want edits to questions to preserve what attendees already submitted, so that changing the form does not destroy or silently rewrite registration data.

**Acceptance Criteria:**
- AC-015: Given a registration stored an answer before a label, help text, required flag, or option changed, when an organizer views or exports that registration, then the answer remains attached to the same question id and shows the option text captured at registration; edits affect future registrations only.
- AC-016: Given an event is cancelled or has ended, when an organizer attempts to add, update, reorder, archive, or restore a question, then the change is rejected under the same event-editing rules that block other event edits, while existing questions and answers remain readable to authorized users.

## Requirements

### Functional Requirements

- FR-001: The `events` schema MUST add an optional `registrationQuestions` array containing `questionId`, `label`, optional `helpText`, `type`, `required`, optional `options`, `position`, and optional `archivedAt`; the `registrations` schema MUST add an optional `answers` array containing `questionId` and `values`. All new fields MUST be optional so existing rows remain valid without a migration. (AC-008, AC-009)
- FR-002: The system MUST provide authenticated Convex mutations to add, update, reorder, archive, and restore registration questions for an event, using the existing event-capability resolver and `edit_event` authorization. (AC-001, AC-002)
- FR-003: Question identifiers MUST be generated on the server with `crypto.randomUUID()` and MUST be treated as opaque stable identifiers; client-supplied question ids are accepted only when matching an existing question of the same event. (AC-001, AC-007)
- FR-004: Question configuration MUST enforce the supported types, length limits, active/total limits, single-line text rules, and case-insensitive label/option uniqueness defined in the assumptions. Validation MUST run in the mutation, not only in the browser. (AC-003)
- FR-005: A question with one or more stored answers MUST reject type changes; archival MUST be a soft state that preserves the question and answers, removes it from the public form, and remains visible in organizer and export views. (AC-004, AC-005, AC-011, AC-015)
- FR-006: The public event query MUST expose only active question definitions and MUST NOT expose answers. The registration modal MUST render those definitions in position order with type-appropriate accessible controls. (AC-006, AC-010)
- FR-007: `registerForEvent` MUST accept an optional answer payload, validate it against the event's current active questions and option lists, reject unknown/archived/duplicate/cross-event question ids, and write the registration and answers atomically. (AC-007, AC-008)
- FR-008: Accepted answers MUST be stored on the registration as non-empty values keyed by question id, with select and checkbox answers storing the exact current option text and checkbox values de-duplicated. (AC-008, AC-015)
- FR-009: Attendee answer data MUST NOT be included in public event rendering, tickets, check-in queries, check-in cards, confirmation emails, or lifecycle emails. (AC-010)
- FR-010: The organizer event dashboard MUST show each attendee's answered questions with current labels in question order, including archived questions, while omitting unanswered questions. (AC-011)
- FR-011: The organizer dashboard CSV and the admin registrations CSV MUST append dynamic question columns as specified in AC-012, preserve existing columns, and use the shared CSV serialization/escaping helper for every field. (AC-012, AC-013)
- FR-012: Question configuration changes MUST be recorded through `logAdminAction` with a new `event.questions_updated` action whose metadata contains only the operation, question id (when applicable), and active/total question counts; it MUST NOT contain answer values. (AC-001)
- FR-013: Question management MUST follow the existing event lifecycle: cancelled and ended events reject configuration changes, while reads remain available to authorized roles. (AC-016)
- FR-014: The organizer question builder MUST let an organizer add a question, choose type and required state, enter help text, manage select/checkbox options, move questions up or down with accessible buttons, archive a question, and restore an archived question. (AC-001, AC-003, AC-005)
- FR-015: Client-side validation MUST mirror the server rules for immediate feedback and MUST preserve the attendee's typed answers when the server rejects the submission. (AC-007, AC-009)

### Non-Functional Requirements

- NFR-001: All question-management and registration functions MUST use `secureQuery`/`secureMutation` (or `requireAdmin` for admin export) so Clerk authentication and the Convex JWT identity are required; no client-supplied user or organizer identity may be trusted. (AC-002, AC-010)
- NFR-002: Authorization MUST be enforced in Convex: `edit_event` for question changes, `view_registrations` for reading attendee answers, and `export_csv` for CSV export. Check-in-only members MUST receive a projection without answers. (AC-002, AC-010, AC-014)
- NFR-003: Question configuration mutations MUST be limited through `@convex-dev/rate-limiter` at 20 operations per minute per acting user, and `registerForEvent` MUST be limited at 10 submissions per minute per user; exceeding a limit MUST return a generic retry message and persist nothing. (AC-003, AC-007, AC-014)
- NFR-004: Every Convex argument MUST be declared with `convex/values`; server-side validation MUST enforce types, bounds, option membership, required answers, uniqueness, and limits. Client validation MUST mirror the same rules. (AC-003, AC-007, AC-009)
- NFR-005: Labels, help text, options, and answers MUST be rendered as text through React's default escaping. No `dangerouslySetInnerHTML` or HTML interpretation may be introduced. CSV values MUST use the shared formula-neutralisation helper. (AC-006, AC-013)
- NFR-006: The feature MUST NOT add environment variables, secrets, tokens, or `.env*` files. Existing Clerk and Convex configuration remains the only server configuration. (AC-002)
- NFR-007: The feature MUST continue to be served over the existing production HTTPS deployment; no new transport or HSTS configuration is introduced because TLS termination remains at the hosting layer. (AC-002)
- NFR-008: The public event page MUST continue to load the event and its active questions in one query, with at most ten active questions and a worst-case answer payload of ten questions; no per-question query or extra network round trip may be added. (AC-006, AC-007)
- NFR-009: The builder and public form MUST remain keyboard-operable and accessible: every input has a programmatic label, checkbox groups use a fieldset/legend, errors are announced and linked with `aria-describedby`, icon-only reorder/archive buttons have `aria-label`, focus remains visible, and the layout remains usable at 360px in dark mode. (AC-006, AC-017)
- NFR-010: Stored question ids and answer values MUST remain stable and immutable after registration; archival, reordering, label edits, and option edits MUST NOT rewrite historical answers or make them disappear from authorized views and exports. (AC-010, AC-011, AC-015)

## UI/UX & Data Requirements

- **Data**: `events.registrationQuestions` is an optional array of embedded question objects. `registrations.answers` is an optional array of `{ questionId, values }` objects. `values` is a string array: one element for text and single-select answers, multiple elements for checkbox answers. Active questions have no `archivedAt`; archived questions keep a timestamp. Position is a zero-based integer used for deterministic ordering.
- **Organizer UI**: Extend the existing event edit dialog with a "Registration questions" section. Show active questions in order, followed by a collapsed or secondary archived section. Each row exposes label, type, required toggle, help text, and options where applicable. Reordering uses visible up/down icon buttons with accessible names, not drag-and-drop. Archive and restore actions require confirmation, and the UI explains that archived answers remain in exports.
- **Public UI**: Extend the existing event registration modal with a section after the standard name/email fields. Render a single-line input for short text, a textarea with character count for long text, a select for single select, and a checkbox group for checkbox questions. Required fields carry a visible marker and `aria-required`. Validation errors appear below the field and focus moves to the first invalid field on submit.
- **Organizer answer view**: Extend the attendee card or its detail panel to show answered questions as label/value pairs in configured order. Checkbox answers render as a comma- or semicolon-separated list. Empty optional answers are omitted. The check-in projection remains unchanged and excludes answers.
- **CSV**: Existing columns keep their current headers and order. Custom headers use the question label and are disambiguated by enforcing unique labels per event. Archived columns are appended after active columns in archival order. Both the organizer client export and the admin server export use `lib/csv.ts` for escaping and formula neutralisation.

## Edge Cases & Error States

- EC-001: Event has no custom questions → registration behaves exactly as today and the answer field is omitted from the stored document.
- EC-002: A required question is added after registrations exist → existing registrations remain valid; new registrations must answer it.
- EC-003: Archived question has answers → it is hidden from the public form but its answers remain in the organizer view and CSV.
- EC-004: An option is removed or renamed → historical answers continue to show the exact option text captured at registration; new submissions may only use current options.
- EC-005: Organizer attempts to change the type of a question with answers → rejected with a clear message; no stored data changes.
- EC-006: Duplicate labels differing only by case or surrounding whitespace → rejected; the duplicate is not saved.
- EC-007: Answer payload repeats a question id, includes an id from another event, or includes an id that has since been archived → rejected; no registration is created.
- EC-008: Required checkbox question has an empty selection → rejected with an error associated with that group.
- EC-009: Question label or answer begins with a spreadsheet formula character → CSV cell is quoted and prefixed with a tab; no formula executes.
- EC-010: Event is full, cancelled, ended, or the attendee is already registered → the existing rejection wins and no answer data is persisted.
- EC-011: Two attendees submit for the last seat concurrently → existing capacity logic remains authoritative; only the successful registration stores answers.
- EC-012: Organizer restores an archived question while ten active questions exist → restore is rejected and the question stays archived.
- EC-013: Organizer loses event access while the editor is open → the save is rejected with the standard access-denied message and local edits are not persisted.
- EC-014: An answer contains quotes, commas, line breaks, or a long text body → stored as text, rendered safely, and exported as one quoted CSV cell.
- EC-015: A select or checkbox option contains a semicolon → the CSV cell remains quoted; the `; ` join is documented as a human-readable convention, not a lossless multi-value encoding.
- EC-016: Event is deleted while answers exist → existing cascading deletion removes registrations and their answers as it does today; no orphan answer documents exist.

## Security Baseline

The constitution's Security Baseline (CON-51x) applies because this feature accepts authenticated organizer input and anonymous attendee input.

| Control | Status | Requirement | Decision |
|---------|--------|-------------|----------|
| CON-511 Authentication | REQUIRED | NFR-001 | All management and registration functions use Clerk-backed `secureQuery`/`secureMutation`; no client identity is trusted. |
| CON-512 Authorization | REQUIRED | NFR-002 | Enforced in Convex with event capabilities; answers are absent from check-in projections. |
| CON-513 Security Headers (Helmet) | NOT APPLICABLE | — | Next.js app; no Express server and no new header surface. Existing `next.config.ts` headers are unchanged. |
| CON-514 Rate Limiting | REQUIRED | NFR-003 | New question-write limit and registration-submit limit through the existing rate limiter. |
| CON-515 Input Validation | REQUIRED | NFR-004 | Convex validators plus server-side semantic validation; Zod/client mirror for feedback. |
| CON-516 NoSQL / Injection Protection | NOT APPLICABLE | — | Typed, parameterized Convex queries; no query strings are assembled. |
| CON-517 XSS Protection | REQUIRED | NFR-005 | React text escaping; no raw HTML; CSV formula neutralisation. |
| CON-518 CSRF Protection | NOT APPLICABLE | — | Convex mutations authenticate with Clerk tokens, not cookie-driven form posts. |
| CON-519 Environment Security | REQUIRED | NFR-006 | No new secrets or environment variables; `.env*` untouched. |
| CON-520 HTTPS / HSTS | REQUIRED | NFR-007 | Existing hosting-layer HTTPS/HSTS remains unchanged. |

## Anti-Redundancy Check

| Asset | Decision | Reuse/Change |
|-------|----------|--------------|
| `convex/schema.ts` | modify | Add optional question and answer fields; no new table needed. |
| `convex/registrations.ts` | modify | Extend `registerForEvent` validation/storage and organizer projections; keep `toCheckInView` answer-free. |
| `convex/events.ts` | modify | Extend event creation/update validators to preserve question fields; public query filters archived questions. |
| New `convex/registrationQuestions.ts` | create | Scoped question-management mutations and organizer read query. |
| `convex/eventAccess.ts` | reuse | Use existing `requireEventCapability` and caps (`edit_event`, `view_registrations`, `export_csv`). |
| `convex/helpers.ts` | reuse | Use `secureMutation`, `secureQuery`, `consumeRateLimit`, and auth error conventions. |
| `convex/rateLimiter.ts` | modify | Add `questionWrite` and `registrationSubmit` buckets. |
| `convex/audit.ts` | modify | Extend action union with `event.questions_updated`; metadata excludes answer values. |
| `convex/exports.ts` | modify | Dynamic registration question columns in the admin CSV path. |
| `lib/csv.ts` | reuse | Existing `serializeCsv`/`escapeCsvField` already quotes and neutralises formulas. |
| `components/event-edit/event-edit-dialog.tsx` | modify | Add the organizer question builder section. |
| `app/(public)/events/[slug]/_components/register-modal.tsx` | modify | Render and submit active custom questions. |
| `app/(main)/my-events/[eventId]/page.tsx` | modify | Show answers and include dynamic columns in the organizer CSV export. |
| `app/admin/registrations/page.tsx` | reuse | No new admin surface required; existing export action gains columns. |
| `components/ui/*` and `lucide-react` | reuse | Use existing Button, Input, Textarea, Select, Dialog, Badge, Label, and icons. |

## Out of Scope

- Attendee editing or withdrawing answers after registration; the registration remains one-shot for a signed-in attendee.
- Reusable question templates across events, copying questions from another event, or organization-wide question libraries.
- Conditional/branching questions, date/time questions, file uploads, rankings, payments, or questions tied to tiers.
- Answer analytics, per-question statistics, filtering the attendee list by answer, or searching answer values.
- Sending custom answers in confirmation, reminder, cancellation, or other lifecycle emails.
- Adding an organizer-facing server CSV endpoint; the existing organizer client CSV and admin server CSV are extended in place.
- Hard-deleting questions that already have answers; archive is the supported removal path.
- Internationalisation of question labels or generated UI copy.

## Dependencies & Risks

- **Depends on**: BP-007's registration schema change. Existing `events`, `registrations`, `eventAccess`, `audit`, `rateLimiter`, and CSV helpers are reused rather than duplicated.
- **Existing stack**: Next.js 16 App Router, React 19, TypeScript 5 strict, Convex, Clerk, Tailwind CSS v4, Zod, `@convex-dev/rate-limiter`, `convex-test`, Vitest, Testing Library.
- **Risk RISK-001**: A hard delete or answer rewrite could destroy registration data. Mitigation: archival only for answered questions, immutable stored values, and AC-015 regression coverage.
- **Risk RISK-002**: Editing a question's type or option list after answers exist could make historical answers unreadable. Mitigation: lock type after first answer, retain stored option text, and reject invalid option membership on new submissions.
- **Risk RISK-003**: Answers are personal data and could leak to check-in staff or public pages. Mitigation: field projection in `toCheckInView`, explicit `view_registrations` checks, and AC-010/AC-014 coverage.
- **Risk RISK-004**: Organizer-entered labels or attendee answers could inject spreadsheet formulas. Mitigation: reuse `escapeCsvField`/`neutralizeCell` in both exports and cover leading formula characters in tests.
- **Risk RISK-005**: Adding question columns to CSV could break existing exports or exceed row limits. Mitigation: preserve base columns, append dynamic columns, retain the 10,000-row cap, and test empty-answer cells.
- **Risk RISK-006**: Unbounded questions or answers could inflate the event document or registration payload. Mitigation: 10 active / 50 total question limits, per-field length limits, and answer payload validation.

## Sources

- Repository facts: `convex/schema.ts`, `convex/registrations.ts`, `convex/eventAccess.ts`, `convex/exports.ts`, `lib/csv.ts`, `app/(public)/events/[slug]/_components/register-modal.tsx`, `app/(main)/my-events/[eventId]/page.tsx`, `components/event-edit/event-edit-dialog.tsx`, `.sdrive/constitution.md`.
- OWASP Foundation, CSV Injection: https://community.owasp.org/attacks/CSV_Injection
- OWASP Web Security Testing Guide, CSV Injection: https://wstg.owasp.org/latest/11-Injection/20-CSV_Injection/
- CWE-1236, Improper Neutralization of Formula Elements in a CSV File: https://cwe.mitre.org/data/definitions/1236.html
- Context7 and Stackwise MCP servers were not available in this session. Architecture and UI decisions are based on repository context; no external guidance was invented for those areas.

## Verification Strategy

- Convex mutation/query tests for authorization, question validation, type immutability, archive/restore, required-answer enforcement, unknown/cross-event ids, atomic failure, rate limits, and audit metadata.
- CSV unit tests for column order, archived ordering, empty answers, checkbox joining, quoting, and formula neutralisation in both exports.
- Component tests for the organizer builder and public registration fields, including keyboard labels, error association, and empty/no-question states.
- Manual checks at 360px in the dark theme and a production build check for no new client bundle regression.
