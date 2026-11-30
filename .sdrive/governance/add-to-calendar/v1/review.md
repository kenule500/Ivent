# Review — add-to-calendar v1

Status: PASS

- Feature: `add-to-calendar`
- Version: v1
- Commit: `f9bbcbe` (implementation); review recorded against `5b7f631`
- Branch: `feature/add-to-calendar` → `main`
- Reviewer: Developer
- Coverage: 10/10 acceptance criteria, 27 tests (TEST-001 … TEST-012)

## Verdict

Every acceptance criterion has a passing, named test. The download works without a
third-party library, the file is a valid RFC 5545 document, the times are absolute
instants so a client cannot shift them, and the actions appear only where an event
page is already visible. No blocking findings.

## Criteria

| AC | Result | Evidence |
| --- | --- | --- |
| AC-001 | pass | TEST-001 — public `GET /api/events/[slug]/calendar.ics` returns 200, `text/calendar`, attachment filename, 5-minute cache |
| AC-002 | pass | TEST-002, TEST-003 — UTC instants, `X-WR-TIMEZONE`, DST boundary resolved per instant, invalid zone falls back to UTC |
| AC-003 | pass | TEST-004, TEST-005 — CRLF, ≤75 octets per line, unicode folding, `; , \n` escaped and round-tripped |
| AC-004 | pass | TEST-006, TEST-007 — three named links on the ticket card and success view, 44px targets, none on cancelled tickets |
| AC-005 | pass | TEST-008 — Google link dates, title, location, `ctz` |
| AC-006 | pass | TEST-009 — Outlook link instants, subject, location, description |
| AC-007 | pass | TEST-007 — the registration success state shows the actions |
| AC-008 | pass | TEST-010 — physical address joined, online says Online, nothing invented |
| AC-009 | pass | TEST-011 — unknown slug 404, past event still downloads, outage 503 |
| AC-010 | pass | TEST-012 — no attendee, email, QR, cookie, or credential data |

## Findings

1. **low (accepted)** — The ICS uses UTC instants rather than a `TZID`. RFC 5545 attaches
   no offset to a `TZID`, and a `TZID` without a `VTIMEZONE` block floats in some clients.
   Documented in `plan.md`; `X-WR-TIMEZONE` and the human "When" line keep the zone.
2. **low (accepted)** — `getEventBySlug` returns an event regardless of status, so a draft
   downloads exactly as it is already viewable at its public URL. Pre-existing visibility,
   no new exposure.
3. **info** — Online events have no join URL in the schema; the download says Online and
   links the event page instead of inventing a meeting link.
4. **info** — `verify.js` gained Next app-router detection so `app/**` endpoints can be
   verified at all; the change is additive.

## Evidence

- `.sdrive/governance/add-to-calendar/v1/test-evidence.json` — 27 passed, 0 failed
- `.sdrive/governance/add-to-calendar/v1/verification.json` — plan matched
- `.sdrive/reports/tests/raw/suite-vitest.json` — JSON reporter output

## Not verified here

- Production build and Lighthouse (needs a Convex deployment URL); the serializer is pure
  string assembly with no new dependency, so the risk is low.
