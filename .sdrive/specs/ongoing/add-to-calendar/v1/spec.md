---
id: BP-002
name: add-to-calendar
version: v1
status: proposed
created: 2026-11-30
updated: 2026-11-30
owner: kenule500
source: .sdrive/product/backlog.md
productItems: [BP-002]
---

# Spec: Add to Calendar

## Overview

### Problem Statement
An attendee who registers for an event receives a QR ticket and a confirmation email, but nothing that puts the event on their calendar. `app/(main)/my-tickets/page.tsx` renders the date and place as text inside the ticket card, and the success state in `register-modal.tsx` sends the attendee straight to `/my-tickets`; neither offers a calendar file or a link to one. The attendee retypes the title, date, and venue by hand, and that is where timezone mistakes happen: `events.timezone` stores the organizer's IANA zone, while the attendee's phone renders whatever zone it is set to. A skipped or mistimed entry is an attendee who does not show up.

### Goals
- One-tap add-to-calendar from the ticket and from the registration success view.
- An `.ics` file every major client accepts, carrying the event's own timezone with the correct UTC offset for that date.
- Google Calendar and Outlook links that open pre-filled.
- No client-side JavaScript and no new runtime dependency.

### Non-Goals
- Attaching the calendar file to the confirmation email (BP-001's delivery surface, a separate change).
- Apple Wallet or Google Wallet passes (BP-003).
- Recurring events, alarms, or reminders inside the calendar entry.
- Editing, cancelling, or rescheduling a published event (BP-009); this version emits `STATUS:CONFIRMED` only.
- Changing registration, ticketing, or check-in.

### Existing Surface
- `convex/schema.ts` - `events` has `title`, `description`, `slug`, `startDate`/`endDate` (epoch ms), `timezone` (IANA string), `locationType` (`physical` | `online`), `venue`, `address`, `city`, `state`, `country`.
- `convex/events.ts` - public `getEventBySlug`, which already resolves the cover image; the ICS route reuses it rather than adding a second read path.
- `app/(main)/my-tickets/page.tsx` - confirmed upcoming ticket cards and the QR modal; no calendar action.
- `app/(public)/events/[slug]/_components/register-modal.tsx` - success state around line 127, then `router.push("/my-tickets")`.
- `lib/event-seo.ts` - an existing server-only helper that formats per-event data; the calendar formatters belong beside it.
- No `app/api` route and no ICS code exist anywhere in the repo.

### Impact
The attendee stops being the integration layer between Ivent and their calendar. The event lands on their phone with the organizer's time and place already correct, which is the difference between a registration and an attendance.

## User Stories

### US-001: Save the event from my ticket
As an attendee holding a confirmed ticket, I want to download the event as a calendar file so that it appears in my calendar without retyping anything.

- **AC-001:** `GET /api/events/[slug]/calendar.ics` returns 200 for a published event with `Content-Type: text/calendar; charset=utf-8` and `Content-Disposition: attachment; filename="<slug>.ics"`.
- **AC-002:** The response contains exactly one `VEVENT` with `UID`, `DTSTAMP`, `DTSTART`, `DTEND`, `SUMMARY`, `DESCRIPTION`, `LOCATION`, and `STATUS:CONFIRMED`, and its times carry the UTC offset that `events.timezone` has on the event's date (including daylight saving).
- **AC-003:** Content lines are folded at 75 octets with CRLF, and text values escape commas, semicolons, backslashes, and newlines per RFC 5545, so Google Calendar and Apple Calendar both accept the file.
- **AC-004:** Every confirmed upcoming registration card in `my-tickets` exposes Download .ics, Google Calendar, and Outlook actions that work with a keyboard and a screen reader.

### US-002: Add with one click in Google or Outlook
As an attendee who lives in a web calendar, I want a prefilled Google or Outlook link so that I do not have to download and import a file.

- **AC-005:** The Google Calendar link opens a pre-filled event with the correct title, UTC start and end, details, and location, and no attendee-specific data.
- **AC-006:** The Outlook link opens a pre-filled compose form with the correct subject, start and end, body, and location.
- **AC-007:** The registration success view offers the same three actions before the redirect to My Tickets.

### US-003: Trust the time and the place
As an attendee, I want the calendar entry to carry the right hour and the real venue so that I do not arrive at the wrong time or address.

- **AC-008:** A physical event renders venue, address, city, state, and country in `LOCATION`; an online event renders `Online` plus the event URL in `DESCRIPTION` and never invents a street address.
- **AC-009:** An unknown or unpublished slug returns 404 with no event data, while a past event still returns a valid ICS file.
- **AC-010:** The ICS and both links contain no attendee name, email, QR payload, or registration id, and the endpoint requires no authentication.

## Functional Requirements

- **FR-001:** The system MUST serve an RFC 5545 ICS document at `/api/events/[slug]/calendar.ics` for any published event, from a server route that reads the event through the existing Convex query. (AC-001, AC-002, AC-003, AC-009)
- **FR-002:** The system MUST render `DTSTART`/`DTEND` using the event's IANA timezone and the offset in force on that date, falling back to UTC when the stored zone is not a valid IANA identifier. (AC-002)
- **FR-003:** The system MUST build Google Calendar and Outlook compose URLs from the same event data, with UTC timestamps and URL-encoded text. (AC-005, AC-006)
- **FR-004:** The My Tickets ticket card MUST expose the three calendar actions for confirmed, upcoming registrations only. (AC-004)
- **FR-005:** The registration success view MUST expose the same three actions. (AC-007)
- **FR-006:** The system MUST format `LOCATION` from the event's location type and address fields, and MUST NOT fabricate an address. (AC-008)
- **FR-007:** The endpoint MUST be public, return 404 for unknown or unpublished slugs, include no attendee data, and keep working for past events. (AC-009, AC-010)

## Non-Functional Requirements

- **NFR-001:** The ticket and success views MUST add no client JavaScript: the actions are plain anchors and a download link to a server route. (AC-004, AC-007)
- **NFR-002:** The ICS route SHOULD answer in under 300 ms at p95 against the existing `by_slug` read, with no scan of registrations. (AC-001)
- **NFR-003:** The new actions MUST meet WCAG 2.1 AA: discernible names, visible focus, 44x44 px targets, and no colour-only meaning. (AC-004, AC-007)
- **NFR-004:** Tests MUST cover line folding, text escaping, DST boundaries, location formatting, and 404 behaviour, not only the happy path. (AC-002, AC-003)

## Edge Cases

- **EC-001:** An event spans a DST transition, so the start offset differs from the end offset; both render correctly.
- **EC-002:** A physical event has only `venue` and `city`, or an online event has no URL; the calendar value degrades to what exists without empty parentheses.
- **EC-003:** `description` is very long or contains CRLF; the value is folded and escaped, not truncated silently.
- **EC-004:** The event runs across midnight or multiple days; `DTEND` remains the real end instant.

## Dependencies

- **internal**: `convex/events.ts` `getEventBySlug` and the `events` table as defined today; no schema change.
- **internal**: `lib/event-seo.ts` formatting helpers; the calendar formatters live beside them.
- **external**: Google Calendar compose endpoint and Outlook deeplink endpoint, both public URL schemes with no API key.

## Risks

- **RISK-001:** A hand-built ICS is rejected by strict clients (folded lines, missing CRLF). Mitigation: parse the generated file with a real ICS parser in tests and assert the event fields.
- **RISK-002:** A stored timezone is not a valid IANA id, producing a wrong absolute time. Mitigation: validate with `Intl.DateTimeFormat` and fall back to UTC, with a test for the fallback.
- **RISK-003:** Deep links exceed practical URL length with long descriptions. Mitigation: cap the description in link URLs and keep the full text in the ICS.

## Assumptions

- The confirmation email is out of scope; the backlog note names the ticket and the confirmation screen, and email delivery belongs to BP-001.
- "Published" means the event exists in `events`, since the schema has no draft/published flag.
