# Tasks: Add to Calendar

## P1 - Calendar core

- [ ] **T1.1** Time and location formatting - UTC seconds, IANA offset with fallback, physical/online location.
- [ ] **T1.2** RFC 5545 serializer - VEVENT fields, escaping, 75-octet folding.
- [ ] **T1.3** Link builders - Google and Outlook URLs with UTC instants and capped text.

## P2 - Public route

- [ ] **T2.1** ICS route handler - headers, cache, by-slug read.
- [ ] **T2.2** Not-found and past events - 404 on unknown, valid file for past.

## P3 - Surfaces

- [ ] **T3.1** Shared calendar actions - accessible group, 44px targets.
- [ ] **T3.2** Ticket card integration - confirmed upcoming only.
- [ ] **T3.3** Success view integration - before the redirect.

## P4 - Verification

- [ ] **T4.1** Serializer and time tests - including parser round-trip and DST.
- [ ] **T4.2** Surface tests - placement, absence, accessible names.
- [ ] **T4.3** Static checks - tsc, eslint, full suite, no client-JS regression.
