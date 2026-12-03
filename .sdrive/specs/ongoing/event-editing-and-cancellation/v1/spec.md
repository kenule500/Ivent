---
id: BP-009
name: event-editing-and-cancellation
version: v1
status: proposed
created: 2026-12-02
updated: 2026-12-02
owner: kenule500
source: .sdrive/product/backlog.md
productItems: [BP-009]
branch: feature/event-editing-and-cancellation
base: main
---

# Spec: Edit, Cancel, and Reschedule a Published Event

## Overview

### Problem Statement

An event is write-once. `convex/events.ts` exposes exactly two lifecycle mutations: `createEvent` inserts the row and `deleteEvent` removes it together with every registration, membership, and invitation it cascades into. There is no path between the two.

That gap is not cosmetic. A typo in the venue, a start time that moves by ninety minutes, or a briefing link that changes are ordinary occurrences, and today the only correction available is destruction: delete the event, destroy every attendee record and ticket, and ask people to register again — with no way to tell them why their ticket stopped working. The alternative is to leave a wrong event published and hope attendees find out somewhere else.

Cancellation has the same gap. An organizer who cannot run an event has one destructive option, `deleteEvent`, which erases the record of everyone who had registered. Attendees are not told anything, and the organizer destroys the evidence they would need to answer "who was coming?".

BP-009 names the missing capability: edit, cancel, and reschedule a published event, and tell the people who registered. Its one declared dependency, BP-001 (lifecycle emails), has shipped, and BP-010 (per-event roles) has shipped too, which means the role resolver this feature must authorize against already exists.

### Goals

- Let an event team change a published event in place, without destroying registrations, tickets, or the public link.
- Keep the public URL stable: a slug never changes because a title did.
- Make cancellation reversible in its consequences and honest in its record: no new registrations, a clear notice on the public page, confirmation email to everyone who was confirmed, and the registrations kept.
- Notify confirmed attendees when a change is material, through the existing idempotent lifecycle email pipeline, without ever rolling back the change because a mail failed.
- Authorize every edit and cancellation through the existing per-event role resolver, so a co-organizer can correct an event and only the owner can cancel or delete it.
- Record every edit, cancellation, and reinstatement in the existing audit log.
- Leave every existing event readable and bookable with no data backfill.

### Non-Goals

- Deleting an event. `deleteEvent` keeps its current owner-only semantics and is not changed by this version.
- Editing an event that has already ended, or editing `organizerId`. Ownership transfer remains out of scope (BP-010).
- Multi-session events, capacity increases by waitlist promotion (BP-008), or per-ticket changes.
- Bumping a ticket when the time changes. Wallet passes (BP-003) and the ticket QR are unchanged.
- In-app notifications, a notification centre, or a message to attendees written by hand.
- Cancelling a single registration, or attendee-initiated transfers.
- Refunds. There is no payment collection in the product; `ticketType: "paid"` records a price only.

### Existing Surface

- `convex/schema.ts` — `events` has no status field; `registrations.status` is `confirmed | cancelled`; `registrations.emailOptOut` is optional and `emailLog.idempotencyKey` is indexed.
- `convex/events.ts` — `createEvent` builds the slug once (`slug-<timestamp>`); `deleteEvent` is owner-only and cascades.
- `convex/eventAccess.ts` — `EventRole` (`owner | co_organizer | check_in`), the `EventCapability` union, `requireEventCapability`, and the single denial string `EVENT_ACCESS_DENIED`.
- `convex/explore.ts` — `getUpcomingEvents`, `getEventsByLocation`, and `getEventsByCategory` read `events` by start-date indexes with no status filter; `convex/search.ts` searches the `search_title` index.
- `convex/lifecycleTemplates.ts` — four templates behind one renderer that escapes every interpolated value; `isTransactional` exempts the confirmation from opt-out.
- `convex/lifecycleEmails.ts` — `sendLifecycleEmail` claims an idempotency row before the provider call and settles it afterwards.
- `convex/emailLog.ts` — `claimLifecycleSend` and `settleLifecycleSend` keyed on `idempotencyKey`.
- `convex/audit.ts` — `logAdminAction`, an action union, and admin-only `getAuditLogs`.
- `app/(main)/my-events/[eventId]/page.tsx` — the owner dashboard with delete; `app/(public)/events/[slug]` renders the public page from `getEventBySlug`.
- `convex/registrations.ts` — `registerForEvent` increments `registrationCount`; this is where a cancelled event must be refused.

## Roles and Permissions

| Action | Owner | Co-organizer | Check-in staff |
| --- | --- | --- | --- |
| View the event and its status | Yes | Yes | Yes |
| Edit event details | Yes | Yes | No |
| Cancel a published event | Yes | No | No |
| Reinstate a cancelled event | Yes | No | No |
| Delete the event (unchanged) | Yes | No | No |

Two capabilities are added to the existing `EventCapability` union: `edit_event` (owner, co-organizer) and `cancel_event` (owner). `delete_event` keeps its current grant. Every new mutation resolves access through `requireEventCapability`, so a change here cannot drift from the team model BP-010 established.

## User Stories

### US-001: Fix a detail on my published event

As an event owner, I want to correct an event after publishing it, so that attendees see accurate information without me destroying their registrations.

**Acceptance Criteria:**
- AC-001: Given the owner or a co-organizer of an event, submitting changed title, description, dates, location, capacity, ticket settings, sponsors, or theme persists the change, updates `updatedAt`, and records an audit row naming the changed fields.
- AC-002: Given an edit that changes the title, the event keeps its original `slug`, so every previously shared link and every ticket still resolves to the event.
- AC-003: Given a user who is neither the owner nor an active member, or a check-in staff member, an edit is refused with the shared denial string and nothing is written.

### US-002: Tell attendees when the event moved

As an event owner, I want attendees to be told when dates or place change, so that nobody travels to the wrong room at the wrong time.

**Acceptance Criteria:**
- AC-004: Given an edit that changes `startDate` or `endDate`, one reschedule notification is scheduled for each confirmed registration of that event, and every other confirmed registration of other events receives nothing.
- AC-005: Given an edit that changes only cosmetic fields, such as the description, tags, or sponsors, no notification is scheduled.
- AC-006: Given a confirmed registration whose attendee opted out of lifecycle email, a reschedule notification is not sent to that attendee; the event change itself still succeeds.
- AC-007: Given the email provider fails for some recipients, the edit still completes, the affected sends are recorded as failed in `emailLog`, and the organizer sees how many notifications failed.
- AC-008: Given the same reschedule is applied twice in a row, the second attempt changes nothing and schedules no second notification.

### US-003: Call off an event without erasing it

As an event owner, I want to cancel an event and tell everyone who registered, so that attendees find out and I keep the record of who was coming.

**Acceptance Criteria:**
- AC-009: Given the owner cancels a published event, the event is marked `cancelled`, `cancelledAt` is recorded, and the cancellation is written to the audit log.
- AC-010: Given a cancelled event, the public page still resolves at its original URL and shows a cancellation notice instead of the registration form.
- AC-011: Given a cancelled event, a new registration is refused with a clear message and `registrationCount` does not change.
- AC-012: Given a cancellation, exactly one cancellation notification is scheduled per confirmed registration and the same cancellation never schedules a second one.
- AC-013: Given an event the caller does not own, including a co-organizer, cancelling is refused with the shared denial string, and the event is unchanged.
- AC-014: Given a cancelled event, checking attendees in is still permitted so the record of who arrived stays accurate.

### US-004: Undo a cancellation I made by mistake

As an event owner, I want to reinstate a cancelled event, so that a mistaken cancellation does not become a permanent one.

**Acceptance Criteria:**
- AC-015: Given a cancelled event, the owner can reinstate it; the public page returns to its registration form, registrations open again, and the audit log records who reinstated it and when.

### US-005: See what changed

As an event owner or platform operator, I want an audit trail of event changes, so that a disputed change can be attributed.

**Acceptance Criteria:**
- AC-016: Given any field edited, the audit row records the editor, the event, the list of changed fields, and for each changed date field the previous and new values, but never attendee personal data.

## Functional Requirements

- FR-001: The system MUST provide an `updateEvent` mutation that accepts the editable subset of event fields and requires the `edit_event` capability.
- FR-002: The system MUST NOT let an edit change `slug`, `organizerId`, `registrationCount`, `createdAt`, or `status`; those fields MUST be rejected rather than silently ignored.
- FR-003: An edit MUST leave the slug unchanged even when the title changes.
- FR-004: The system MUST recompute and validate the same invariants on edit that `createEvent` enforces: country resolution, currency support, physical events needing a city and country, at most six sponsors with 1–60 character names, and end not before start.
- FR-005: The system MUST refuse an edit whose capacity is below the number of confirmed registrations, and MUST NOT alter existing registrations when capacity is raised or lowered above that count.
- FR-006: The system MUST provide a `cancelEvent` mutation gated on the `cancel_event` capability that sets `status: "cancelled"` and `cancelledAt`, and MUST be idempotent.
- FR-007: The system MUST provide a `reinstateEvent` mutation gated on `cancel_event` that returns the event to `status: "published"` and clears `cancelledAt`.
- FR-008: Every event-scoped query that feeds a public listing MUST exclude cancelled events, and the public event page MUST still resolve a cancelled event with its status.
- FR-009: `registerForEvent` MUST refuse a cancelled or ended event with a specific, non-enumerating message, and MUST NOT increment `registrationCount`.
- FR-010: The system MUST schedule a reschedule notification at most once per confirmed registration when `startDate` or `endDate` changes.
- FR-011: The system MUST schedule at most one cancellation notification per confirmed registration when an event is cancelled.
- FR-012: Notification delivery MUST run through the existing lifecycle dispatch so that idempotency and the opt-out rule are applied in one place.
- FR-013: Attendee opt-out MUST suppress the reschedule notification and MUST NOT suppress the cancellation notification, which is treated as transactional.
- FR-014: A notification failure MUST NOT roll back or fail the originating edit or cancellation.
- FR-015: `checkInAttendee` MUST continue to work for a cancelled event and MUST refuse once the event has ended.
- FR-016: Every edit, cancellation, and reinstatement MUST write an audit row with the actor, event, changed field names, and date before/after values only.

## Non-Functional Requirements

- NFR-001: An edit MUST validate before writing, so a rejected edit leaves the event byte-for-byte unchanged.
- NFR-002: Notification fan-out MUST be bounded; a single edit must not schedule more than 500 notifications, and the remainder MUST be processed by the existing sweep rather than in the request.
- NFR-003: Audit rows MUST NOT contain attendee names, email addresses, or ticket codes.
- NFR-004: The `events` table MUST remain queryable by the existing indexes; a new status index MUST be additive and no existing index may be removed.
- NFR-005: Every new mutation MUST use `secureMutation` and declare `convex/values` validators, per CON-205 and CON-207.
- NFR-006: Where an input is user-supplied free text that reaches an email body, it MUST be escaped by the lifecycle renderer rather than interpolated raw (CON-517).
- NFR-007: The feature MUST NOT introduce a new third-party dependency.
- NFR-008: An event that already has registrations MUST remain readable after any edit, so no attendee sees a broken ticket.

## Security Baseline

The feature touches authentication (role resolution), user input (every editable field), and an HTTP surface (the public event page and a new organizer action). Each REQUIRED control from CON-51x is addressed:

| Control | Status | How this version meets it |
| --- | --- | --- |
| CON-511 Authentication | REQUIRED | All new mutations are `secureMutation`; the Clerk JWT is validated before the handler runs. |
| CON-512 Authorization | REQUIRED | `requireEventCapability` gates every mutation; `edit_event` and `cancel_event` are granted by role in `convex/eventAccess.ts`. Denial text is the shared `Event not found or access denied.` |
| CON-513 Security Headers | NOT APPLICABLE | Next.js project with no Express server; header changes would use `next.config.ts` and none are needed here. |
| CON-514 Rate Limiting | REQUIRED | `updateEvent` and `cancelEvent` declare a rate-limit name and reuse `@convex-dev/rate-limiter` through `secureMutation`. |
| CON-515 Input Validation | REQUIRED | Every field has a `convex/values` validator; country, currency, sponsor, and capacity rules are re-run on edit. |
| CON-516 NoSQL/Injection | NOT APPLICABLE | Convex queries are typed and parameterized; no query strings are assembled. |
| CON-517 XSS | REQUIRED | Notification bodies are rendered by `lifecycleTemplates`, which escapes every interpolated value; no `dangerouslySetInnerHTML` is added. |
| CON-518 CSRF | NOT APPLICABLE | Mutations are Convex RPCs authenticated by a Clerk token, not cookie form posts. |
| CON-519 Environment Security | REQUIRED | The feature reads only the existing `SITE_URL`; no new secret is introduced. |
| CON-520 HTTPS/HSTS | REQUIRED | Unchanged; enforced at the hosting layer. The cancellation link in the email uses the existing `SITE_URL`. |

## Edge Cases

- EC-001: An event whose start date is in the past is editable in its record but refuses cancellation, because cancelling an ended event notifies nobody usefully. Expected: the mutation refuses with a clear message.
- EC-002: A reschedule that moves the event into the past. Expected: refused by the same end-not-before-start and future-date validation.
- EC-003: Cancelling an event with zero confirmed registrations. Expected: the event is cancelled and no notification is scheduled.
- EC-004: Reinstating an event whose start date has since passed. Expected: reinstatement succeeds only if the event has not ended; otherwise refused.
- EC-005: Capacity lowered to exactly the confirmed count. Expected: accepted.
- EC-006: A reschedule on an event whose attendees all opted out. Expected: no sends, and the organizer sees zero notified rather than an error.
- EC-007: A public page cached from before the cancellation. Expected: revalidation on the status change so the notice appears; the page is never a hard 404.

## Dependencies

- `convex/eventAccess.ts` (internal) - existing; two new capabilities.
- `convex/lifecycleTemplates.ts`, `convex/lifecycleEmails.ts`, `convex/emailLog.ts` (internal) - existing; two new templates.
- `@convex-dev/rate-limiter` (library) - existing.
- Mailtrap via `convex/emailService.ts` (external) - existing.
- No new package.

## Risks

- RISK-001: A mistaken cancellation notifies every attendee irreversibly. Mitigation: reinstatement exists, the confirmation step is explicit, and the notification is scheduled only after the status is written.
- RISK-002: A reschedule schedules hundreds of sends in one mutation. Mitigation: NFR-002 bounds the fan-out to 500 per edit and the sweep handles the rest.
- RISK-003: Cancelled events leak into discovery listings, so attendees book an event that is off. Mitigation: FR-008 filters at every listing query, and AC-011 blocks the registration path independently, so a missed listing filter cannot admit a booking.
- RISK-004: Deleting the cascade semantics of `deleteEvent` into an edit path would silently drop registrations. Mitigation: FR-002 rejects protected fields explicitly.
- RISK-005: The audit row records personal data. Mitigation: NFR-003 limits the row to field names and date values.

## Assumptions

- A published event ends at `endDate`; cancellation and reinstate both refuse once that has passed.
- Email delivery is best-effort in the hosted deployment; the local and CI environment has no Mailtrap key, and the tests exercise the failure path deliberately.
- The lifecycle renderer is the only sanctioned way to build an attendee email; hand-written HTML is not introduced for the new templates.
- No external research was required; the specification is grounded in the repository and the product backlog.

## Open Questions

- Should a reschedule notification include a new calendar attachment? Deferred: the ICS generator (BP-002) links by slug, which this version keeps stable.
