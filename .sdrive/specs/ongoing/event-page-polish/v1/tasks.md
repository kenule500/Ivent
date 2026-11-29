# Tasks: Event Page Polish (v1)

## P0 - Data and server data path
- [x] **T1.1** Add the sponsors array to the events schema - FR-007, NFR-004 / AC-007
- [x] **T1.2** Validate and persist sponsors on create - FR-007, NFR-001, NFR-002, NFR-003, NFR-004 / AC-007, AC-009
- [x] **T1.3** Resolve sponsor logo URLs in the public event query - FR-006, FR-009 / AC-007
- [x] **T1.4** Delete sponsor logos with the event - FR-010 / AC-010

## P1 - Metadata and share image (depends on P0)
- [x] **T2.1** Add the site URL and SEO helper module - FR-001, FR-003, NFR-006, NFR-007, NFR-010 / AC-001, AC-002
- [x] **T2.2** Add the event segment layout with metadata and JSON-LD - FR-001, FR-002, FR-004, FR-012, NFR-005, NFR-011 / AC-002, AC-006, AC-011
- [x] **T2.3** Generate the per-event Open Graph image - FR-005, FR-011, FR-013, NFR-008 / AC-003, AC-004, AC-012
- [x] **T2.4** Return not-found metadata and a 404 image - FR-011, NFR-010 / AC-005

## P2 - Sponsor editor and page (depends on P0)
- [x] **T3.1** Build the sponsor editor in the create-event form - FR-008, NFR-004, NFR-005, NFR-009 / AC-007, AC-009
- [x] **T3.2** Render the sponsor section on the event page - FR-009, NFR-009 / AC-007, AC-008

## P3 - Verification (depends on P1, P2)
- [x] **T4.1** Run formatter, linter, and typechecker - NFR-008
- [ ] **T4.2** Check the rendered outputs manually - NFR-008, NFR-009, NFR-011 / AC-008, AC-011, AC-012 (deferred: no Convex URL or Clerk keys in this environment; run on a deployment before sign-off)
- [x] **T4.3** Validate governance artifacts - NFR-010