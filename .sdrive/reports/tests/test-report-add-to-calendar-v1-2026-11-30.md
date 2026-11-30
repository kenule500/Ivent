# Test Report: Add to Calendar (v1)

## 1. Summary
- **Date:** 2026-11-30
- **Feature:** add-to-calendar
- **Version:** v1
- **Total ACs:** 10
- **Tested ACs:** 10
- **Coverage:** 100%
- **Tests Passed:** 27/27 for the feature; 287/287 for the repository suite
- **Evidence:** `.sdrive/governance/add-to-calendar/v1/test-evidence.json` (exit 0, 27 passed, 0 failed, 0 skipped, commit `d43663d`, TEST-001…TEST-012)

## 2. AC → Test Mapping
| AC ID | Test ID | File | Status |
|-------|---------|------|--------|
| AC-001 | TEST-001 | test/add-to-calendar/calendar.test.ts, route.test.ts | ✅ Pass |
| AC-002 | TEST-002, TEST-003 | test/add-to-calendar/calendar.test.ts | ✅ Pass |
| AC-003 | TEST-004, TEST-005 | test/add-to-calendar/calendar.test.ts | ✅ Pass |
| AC-004 | TEST-006, TEST-007 | calendar-actions.test.tsx, surfaces.test.tsx | ✅ Pass |
| AC-005 | TEST-008 | test/add-to-calendar/calendar.test.ts | ✅ Pass |
| AC-006 | TEST-009 | test/add-to-calendar/calendar.test.ts | ✅ Pass |
| AC-007 | TEST-007 | test/add-to-calendar/surfaces.test.tsx | ✅ Pass |
| AC-008 | TEST-010 | test/add-to-calendar/calendar.test.ts | ✅ Pass |
| AC-009 | TEST-001, TEST-011 | test/add-to-calendar/route.test.ts | ✅ Pass |
| AC-010 | TEST-012 | calendar.test.ts, route.test.ts | ✅ Pass |

## 3. What each suite proves
- **TEST-001 (route, attachment):** the public route answers 200 with `text/calendar`, a slug-based filename, and a five-minute public cache; the filename builder strips path separators.
- **TEST-002/003 (instants and DST):** times are emitted as UTC instants with `X-WR-TIMEZONE`, a fall-back boundary produces -04:00 then -05:00, and an invalid zone degrades to UTC.
- **TEST-004/005 (RFC 5545):** CRLF line endings, ≤75 octets per line, unicode folding without splitting characters, and `; , \n` escaping that round-trips.
- **TEST-006/007 (surfaces):** three named links, 44px targets, nothing rendered for incomplete data, one action group on an upcoming ticket, none on a cancelled one, and the same group after registering.
- **TEST-008/009 (provider links):** Google carries UTC dates, title, location, and `ctz`; Outlook carries ISO instants, subject, location, description.
- **TEST-010 (location):** physical addresses join venue/address/city/state/country, online says Online, and empty fields become "Location to be announced".
- **TEST-011 (failure modes):** unknown slug 404, past event still downloads, backend outage 503.
- **TEST-012 (privacy):** no attendee, email, QR, cookie, or credential data in the document, the links, or the response.

## 4. Not verified in this environment
- Production build and Lighthouse need a Convex deployment URL. The serializer is pure string assembly and no dependency was added.
