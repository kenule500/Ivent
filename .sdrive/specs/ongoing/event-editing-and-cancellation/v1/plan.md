# Technical Plan - Edit, Cancel, and Reschedule a Published Event (BP-009)

Feature: `event-editing-and-cancellation` - Version: v1 - Branch: `feature/event-editing-and-cancellation` (base `main`)

## 1. Approach

An event is currently write-once: `createEvent` inserts it and `deleteEvent` destroys it with every registration attached. This version inserts the missing middle - a validated edit, a soft cancellation, and a reinstatement - without touching either end.

Three decisions shape the work:

1. **One new module owns the write path.** `convex/eventEditing.ts` holds `updateEvent`, `cancelEvent`, and `reinstateEvent`, the shared field validator, the change diff, the audit writer, and the notification fan-out. `convex/events.ts` keeps creation and deletion and shares the validator, so the two paths cannot drift apart in what they consider valid.
2. **Authorization is not re-implemented.** Two capabilities are added to the BP-010 resolver (`edit_event` for owner and co-organizer, `cancel_event` for the owner) and every mutation calls `requireEventCapability`. A mistake in the edit form can therefore never grant access the team model does not already allow.
3. **Notifications reuse the lifecycle pipeline end to end.** Two templates are added to `lifecycleTemplates.ts`; dispatch goes through the existing claim-then-send action, which already owns idempotency and the opt-out rule. Nothing about delivery is rewritten, which is why a repeated reschedule cannot double-send.

Cancellation is a status, not a delete. The slug survives, so every shared link and every issued ticket keeps resolving; the registrations survive, so the organizer still knows who was coming; and the audit trail survives, so a disputed cancellation is attributable.

## 2. Components

| Component | Action | Responsibility | Requirements |
| --- | --- | --- | --- |
| `convex/schema.ts` | modify | Optional `status`, `cancelledAt`, `cancelledBy`; additive `by_status_startDate` index; existing indexes retained | FR-006, FR-008, NFR-004 |
| `convex/eventAccess.ts` | modify | `edit_event` and `cancel_event` in the capability union and role table | FR-001, FR-006, FR-007 |
| `convex/eventEditing.ts` | create | The three mutations, the shared validator, the diff, the audit row, the bounded fan-out | FR-001 to FR-007, FR-016 |
| `convex/events.ts` | modify | Reuses the shared validator; keeps slug assignment; `deleteEvent` unchanged | FR-002, FR-004 |
| `convex/explore.ts` | modify | Cancelled events excluded from every listing query | FR-008 |
| `convex/search.ts` | modify | Cancelled events excluded from title search | FR-008 |
| `convex/registrations.ts` | modify | Registration refused on a cancelled event; check-in still allowed | FR-009, FR-015 |
| `convex/lifecycleTemplates.ts` | modify | `reschedule_notice` and `event_cancelled`; only the latter is transactional | FR-012, FR-013, NFR-006 |
| `convex/lifecycleEmails.ts` | modify | Dispatches the two new templates through the existing action | FR-012, FR-014 |
| `convex/lifecycleSweeps.ts` | modify | Drains fan-out beyond the per-request bound | NFR-002 |
| `convex/audit.ts` | modify | `event.updated`, `event.cancelled`, `event.reinstated` | FR-016 |
| `components/event-edit/event-edit-dialog.tsx` | create | The edit form over shared UI primitives | AC-001 |
| `app/(main)/my-events/[eventId]/page.tsx` | modify | Edit, Cancel, Reinstate actions from resolved capabilities; cancelled banner | AC-001, AC-009, AC-015 |
| `app/(public)/events/[slug]/*` | modify | Cancellation notice in place of the registration form | AC-010 |

## 3. Data Model

`events` gains three optional fields and one index. Optional matters: without a backfill, a missing `status` reads as published, so every existing event keeps working through the deploy.

+--------------------------+--------------------------+---------+
| Field                    | Type                     | Change  |
+--------------------------+--------------------------+---------+
| status                   | "published" | "cancelled"| add     |
| cancelledAt              | number                   | add     |
| cancelledBy              | id("users")              | add     |
| updatedAt                | number                   | keep    |
| slug                     | string                   | keep    |
+--------------------------+--------------------------+---------+

New index: `by_status_startDate` on `(status, startDate)`. It is additive - no existing index is dropped, so every current query keeps its plan (NFR-004).

`registrations` and `auditLogs` are unchanged in shape; the latter only gains three action literals.

### Flow

```
organizer action
  -> requireEventCapability(ctx, eventId, user, "edit_event" | "cancel_event")
  -> validate the submitted subset (shared with createEvent)
  -> reject protected fields: slug, organizerId, registrationCount, createdAt, status
  -> diff against the stored row
  -> patch event + updatedAt
  -> write one audit row (field names, date before/after only)
  -> if a date field changed OR status became cancelled:
       schedule one dispatch per confirmed registration (max 500)
       remainder drained by the notice sweep
```

## 4. API Contracts

| Method | Endpoint | Auth | Purpose |
| --- | --- | --- | --- |
| mutation | `convex.eventEditing.updateEvent` | required | Edit the allowed subset; returns changed fields and the notification outcome |
| mutation | `convex.eventEditing.cancelEvent` | required | Soft-cancel; returns notified and failed counts |
| mutation | `convex.eventEditing.reinstateEvent` | required | Return a cancelled event to published |
| mutation | `convex.registrations.registerForEvent` | required | Now refuses a cancelled event |
| query | `convex.events.getEventBySlug` | public | Now returns `status` so the page can render a notice |

Every new mutation is a `secureMutation` with `convex/values` validators (NFR-005). Each returns an explicit result rather than throwing on delivery failure, because a mail failure must not roll back the change (FR-014).

## 5. Security

- **CON-205 / CON-207 (NFR-005).** Authentication runs before the handler; every input has a validator; capability resolution runs before any field of the submission is trusted.
- **CON-206 / CON-517 (NFR-003, NFR-006).** The audit metadata is assembled from a whitelist of field names and date values, so attendee identifiers cannot reach it. Email bodies flow through `renderLifecycleEmail`, which escapes every interpolated value; the new templates add no raw HTML.
- **CON-512.** Both new capabilities widen nothing beyond the team model: a check-in staff member is refused by the same shared denial string as a stranger, so the response does not confirm the event exists.

## 6. Performance

- **NFR-001** - the whole submission is validated before the first write, so a rejected edit performs no database mutation.
- **NFR-002** - at most 500 dispatches are scheduled per mutation; the sweep drains the remainder. The claim-then-send ordering makes a repeated sweep safe.
- **NFR-004** - cancelled rows stay in every existing index; the status filter is applied to the bounded result of an index read, so no query changes shape.

## 7. Dependencies

No package is added (NFR-007). The feature reuses `@convex-dev/rate-limiter`, the Mailtrap transport in `convex/emailService.ts`, and the existing lifecycle renderer.

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| A mistaken cancellation notifies everyone irreversibly | Reinstatement exists, the UI confirms explicitly, and notifications are scheduled only after the status write |
| A reschedule schedules hundreds of sends | Fan-out capped at 500 per mutation; the sweep drains the rest |
| Cancelled events leak into discovery | Filtered at every listing, and the registration path refuses independently |
| An edit path reaching cascade semantics would drop registrations | Protected fields are rejected explicitly, not silently ignored |
| The audit row records personal data | Whitelist of field names and date values only |
