# Plan: Add to Calendar

## Approach

Generate the calendar artifacts on the server from the event we already read. One pure module (`lib/calendar.ts`) owns everything RFC 5545: UTC formatting, IANA offset with a UTC fallback, escaping, 75-octet folding, the VEVENT body, location formatting, and the two deep-link builders. The route handler is a thin wrapper; the UI is a shared action group rendered by two existing surfaces.

Why not a library: the document is one VEVENT with twelve properties, and a dependency would still need our timezone and location logic. Hand-rolling keeps the bundle at zero and makes the output testable byte-for-byte. The cost is RFC correctness, which the tests pay for.

## Components

| Component | Action | Responsibility |
| --- | --- | --- |
| `lib/calendar.ts` | create | Format, serialize, link. No Convex imports, no React. |
| `app/api/events/[slug]/calendar.ics/route.ts` | create | GET, resolve by slug, headers, 404. |
| `components/calendar-actions.tsx` | create | Accessible Download / Google / Outlook group. |
| `app/(main)/my-tickets/page.tsx` | modify | Render actions on confirmed upcoming tickets. |
| `app/(public)/events/[slug]/_components/register-modal.tsx` | modify | Render actions in the success state. |

## Data and flow

No schema change. The route performs one `getEventBySlug` read, passes the event to the serializer, and returns bytes. Times are stored as epoch milliseconds, so the absolute instant is already correct; the work is expressing it in the event's zone and computing that zone's offset on the event date.

## API

`GET /api/events/[slug]/calendar.ics` - public, no auth.

- 200: `text/calendar; charset=utf-8`, `Content-Disposition: attachment; filename="<slug>.ics"`, `Cache-Control: public, max-age=300`.
- 404: unknown slug, empty body.
- The response never varies by user, so caching it publicly is safe.

## Time and place rules

- `DTSTART`/`DTEND` are UTC instants, computed per instant with `Intl.DateTimeFormat`, so a DST transition inside the event is handled. The event zone still appears in `X-WR-TIMEZONE`, the human "When" line, and Google's `ctz`.
- **Deviation:** the plan first said "TZID plus offset". RFC 5545 has no offset on a TZID line, and a TZID without a VTIMEZONE block is treated as floating local time by some clients - the exact bug this feature removes. UTC was chosen instead.
- Unknown zone: render UTC and continue; do not fail the request.
- Physical: join `venue`, `address`, `city`, `state`, `country`, skipping blanks.
- Online: `LOCATION:Online` and the event URL in `DESCRIPTION`.

## Links

- Google: `https://calendar.google.com/calendar/render?action=TEMPLATE&text=...&dates=<start>/<end>&details=...&location=...` with UTC `YYYYMMDDTHHMMSSZ` dates.
- Outlook: `https://outlook.live.com/calendar/0/deeplink/compose?subject=...&startdt=...&enddt=...&body=...&location=...` with ISO-8601 UTC.
- Description in links is capped so the URL stays under practical limits.

## Test strategy

- Unit: folding at 75 octets, CRLF, escaping of `, ; \\ \n`, DST boundary, cross-midnight, invalid zone fallback, physical vs online location.
- Unfold the generated document in the test and assert the fields, octet limits, and escaping survive the round trip. No parser dependency was added: the conformance rules are checked directly.
- Component: actions present and accessible on an upcoming confirmed ticket; absent for cancelled or past tickets; present in the success view.
