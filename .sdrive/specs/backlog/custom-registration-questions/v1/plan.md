# Technical Plan - Custom registration questions with per-question CSV columns (BP-007)

Feature: `custom-registration-questions` - Version: v1 - Branch: `feature/custom-registration-questions` (base `main`)

## 1. Approach

Custom questions are stored as an embedded, ordered array on each event and answers as an embedded array on each registration. This keeps the existing event and registration data model intact, avoids a migration for already-stored rows, and lets the public query return a safe projection without joining a second table.

Three decisions shape the work:

1. **One shared domain module owns question rules.** `lib/registrationQuestions.ts` holds the pure TypeScript types, constants, validation, public projection, answer normalization, and CSV cell rendering. `convex/registrationQuestions.ts` owns the Convex mutations and organizer query and calls the same rules, so the builder and the server cannot disagree on what is valid.
2. **Question ids are server-generated UUIDs and are immutable.** A question's type and option set never change after creation. Label and help text can change while active, but archiving freezes them. This keeps historical answers meaningful and CSV columns stable.
3. **Authorization is reused, not re-implemented.** Question edits require the existing `edit_event` capability, so owner and co-organizer can manage questions and check-in staff cannot. `registerForEvent` performs answer validation, so a stale form or a crafted client cannot bypass required questions or inject values for archived questions.

CSV columns are appended the same way in both export paths by calling the shared column builder, and every value passes through the existing `lib/csv.ts` escaping and formula neutralisation.

## 2. Components

| Component | Action | Responsibility | Requirements |
| --- | --- | --- | --- |
| `convex/schema.ts` | modify | Add optional `registrationQuestions` array to events and optional `answers` array to registrations | FR-001, FR-005, FR-006, FR-007, NFR-001, NFR-010 |
| `lib/registrationQuestions.ts` | create | Types, constants, validation, projection, answer normalization, cell rendering, CSV column builder | FR-002 to FR-011, NFR-004, NFR-005, NFR-008 to NFR-010 |
| `convex/registrationQuestions.ts` | create | Organizer query and mutations, authorization, rate limiting, audit metadata | FR-001 to FR-004, FR-009 to FR-013, NFR-003, NFR-007 |
| `convex/events.ts` | modify | Include the active-question public projection in `getEventBySlug` | FR-005, NFR-008 |
| `convex/registrations.ts` | modify | Validate and persist answers in `registerForEvent`; keep `toCheckInView` answer-free | FR-006 to FR-008, NFR-001, NFR-002 |
| `convex/audit.ts` | modify | Add `event.questions_updated`; metadata excludes answer values | FR-013, NFR-003 |
| `convex/rateLimiter.ts` | modify | Add the `registrationQuestionWrite` bucket | FR-013, NFR-003 |
| `components/event-edit/registration-questions-builder.tsx` | create | Ordered builder UI for add, edit, reorder, archive, restore, and errors | FR-001 to FR-004, FR-009, FR-010, FR-012, NFR-009 |
| `components/event-edit/event-edit-dialog.tsx` | modify | Embed the question builder for authorized organizers | FR-001, FR-009, FR-012, FR-014 |
| `app/(main)/my-events/[eventId]/page.tsx` | modify | Wire builder data, attendee answers, and dynamic CSV columns | FR-011, FR-012, FR-014, NFR-005 |
| `app/(main)/my-events/_components/attendee-card.tsx` | modify | Render each stored answer beneath attendee details | FR-011, NFR-002 |
| `app/(public)/events/[slug]/_components/register-modal.tsx` | modify | Render, validate, and submit active question answers | FR-005, FR-006, NFR-004, NFR-008, NFR-009 |
| `convex/exports.ts` | modify | Append dynamic question columns to the registrations export | FR-011, AC-012, AC-013 |
| `lib/csv.ts` | reuse | Existing escaping and formula neutralisation remains the only serialization helper | FR-011, NFR-005 |

## 3. Data Model

### `events.registrationQuestions`

Optional array. Each entry contains:

```
{
  questionId: string,       // server-generated UUID, immutable
  label: string,            // 1-200 chars, unique per event, case-insensitive after trim
  helpText?: string,        // 0-300 chars
  type: "short_text" | "long_text" | "single_select" | "checkbox",
  required: boolean,
  options?: string[],       // 2-20 unique options of 1-100 chars; select types only
  position: number,         // zero-based active order
  archivedAt?: number       // absent while active
}
```

The stored document is the source of truth. Archived questions keep their answers and remain ordered by `archivedAt` for CSV output. No new table and no migration are needed because every field is optional.

### `registrations.answers`

Optional array of `{ questionId: string, values: string[] }`. Text and single-select answers hold one value; checkbox answers hold one or more values. Missing optional answers are omitted. The existing indexes and every existing registration field are unchanged.

## 4. API Contracts

| Method | Path | Action | Responsibility |
| --- | --- | --- | --- |
| GET | `convex.registrationQuestions.listForOrganizer` | create | Return active and archived questions for an event the caller can `edit_event` |
| POST | `convex.registrationQuestions.addQuestion` | create | Validate, generate the UUID, append to the active order, audit, rate-limit |
| POST | `convex.registrationQuestions.updateQuestion` | create | Edit label, help, required, and options while active; reject type changes after an answer exists |
| POST | `convex.registrationQuestions.reorderQuestions` | create | Persist a new active order from an ordered question-id list |
| POST | `convex.registrationQuestions.archiveQuestion` | create | Mark archived and record the archival timestamp without deleting answers |
| POST | `convex.registrationQuestions.restoreQuestion` | create | Clear the archive only when fewer than ten active questions remain |
| GET | `convex.events.getEventBySlug` | modify | Return only active questions in position order with internal fields stripped |
| POST | `convex.registrations.registerForEvent` | modify | Validate answers against current configuration, then persist and increment |
| GET | `convex.registrations.getEventRegistrations` | reuse | Existing full-registration query now carries the optional answers field |
| POST | `convex.exports.generate` | modify | Append dynamic question columns to the admin registrations CSV |

## 5. Security Considerations

- Question management requires `edit_event`; check-in staff cannot read or change question definitions.
- Public registration never receives archived questions or internal metadata.
- Answers are validated server-side against the event's current configuration before the registration count is incremented.
- Check-in projections explicitly omit answers; an organizer's answer view requires `view_registrations`.
- Audit metadata records counts and question ids but never answer values.
- Rate limits cover question writes and public registration submissions.
- Every CSV field uses `lib/csv.ts`, which quotes values and neutralises formula-leading characters.

## 6. Performance Considerations

- Questions are embedded, so the public event query returns the event and its active definitions in one round trip.
- Check-in projections exclude answers, keeping QR scans and offline payloads small.
- CSV generation reuses existing row caps and builds columns from already-loaded question definitions.
- No new indexes are required; question reads are limited to at most 10 active and 50 total per event.

## 7. Dependencies

- `convex` validators and generated types
- `@convex-dev/rate-limiter`
- `zod` for client form validation
- `lib/csv.ts` for serialization

No new third-party package or environment variable is introduced.

## 8. Risks & Mitigations

- **RISK-001**: Immutable type and options could feel restrictive. Mitigation: label and help text remain editable while active, and archiving preserves history.
- **RISK-002**: Archived labels remain unique and can block reuse. Mitigation: this prevents duplicate CSV headers and keeps historical columns unambiguous.
- **RISK-003**: A registration submitted against stale question state could fail. Mitigation: validation runs before count increment and returns field-level errors without writing.
- **RISK-004**: Answer values can contain CSV-injection payloads. Mitigation: all values pass through the shared CSV helper.
- **RISK-005**: Dynamic columns can widen exports. Mitigation: preserve base columns, append only question columns, and retain row caps.

## 9. Traceability

Every requirement maps to a component above and to tasks in `tasks.md`. The question domain module is the single implementation point for the validation, ordering, and CSV rules that the builder, public form, and both exports share.
