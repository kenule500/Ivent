# Tasks — Organizer public profile and verified badge (BP-012)

21 tasks across six phases. Each task is independently verifiable; the test phase closes the loop against the specification.

## Phase P1 — Data model and shared domain

- [ ] **T1.1** Add optional organizerProfiles and organizerVerificationRequests tables plus by_user, by_slug, by_verification, by_profile, by_user_status, and by_status_submitted indexes to convex/schema.ts. (FR-001, FR-003, FR-005, FR-007) — AC-001, AC-011, AC-013
- [ ] **T1.2** Create lib/organizerProfile.ts with bounds, reserved slugs, slug/email/HTTPS validation, public projections, and badge eligibility. (FR-003, FR-009, FR-010, NFR-004, NFR-005, NFR-011) — AC-003, AC-004, AC-009, AC-010
- [ ] **T1.3** Add organizerProfileWrite (10/minute) and verificationSubmit (3/hour) limiters, and audit actions for profile and verification events without private values. (FR-011, FR-012, NFR-003, NFR-010) — AC-001, AC-011, AC-014, AC-015, AC-016, AC-017

## Phase P2 — Organizer profile backend

- [ ] **T2.1** Add organizerProfiles.getMine and upsert with secureMutation, ownership, applyRateLimit, slug uniqueness/immutability, validation, and audit metadata. (FR-002, FR-003, FR-010, FR-011, FR-012) — AC-001, AC-002, AC-003, AC-004, AC-017
- [ ] **T2.2** Add setPublished with an owned-event check, publishedAt, audit entry, and public path response. (FR-004, FR-011, FR-012) — AC-005
- [ ] **T2.3** Add getPublicBySlug returning an allow-listed organizer, up to 24 upcoming and 12 past non-cancelled events, and null for unpublished/unknown slugs. (FR-005, FR-009, FR-013, NFR-008, NFR-011) — AC-006, AC-007, AC-009, AC-010

## Phase P3 — Verification backend

- [ ] **T3.1** Add getMine, submit, and withdraw with private validation, one-pending enforcement, status transitions, rate limit, and audit writes. (FR-007, FR-010, FR-011, FR-012, NFR-001, NFR-002, NFR-010) — AC-011, AC-012, AC-017
- [ ] **T3.2** Add listForAdmin with requireAdmin, status filter, bounded results, and private evidence projection. (FR-008, FR-013, NFR-002, NFR-011) — AC-013
- [ ] **T3.3** Add admin decisions with pending guards, reason validation, atomic profile status updates, audit entries, and badge eligibility changes. (FR-008, FR-009, FR-011, NFR-002, NFR-010) — AC-014, AC-015, AC-016
- [ ] **T3.4** Extend the public event query with an allow-listed organizer display name, slug, and verified flag without private fields. (FR-006, FR-009, FR-013, NFR-008) — AC-008, AC-009, AC-010

## Phase P4 — Public surfaces

- [ ] **T4.1** Create VerifiedBadge with visible text, SVG title, focus-safe markup, and eligibility guard; add badge styles for light and dark mode. (FR-009, NFR-005, NFR-009) — AC-009, AC-018
- [ ] **T4.2** Create /organizers/[slug] with metadata, not-found handling, identity block, links, badge, upcoming/past event cards, and empty states. (FR-005, FR-009, FR-013, NFR-008, NFR-009, NFR-011) — AC-006, AC-007, AC-009, AC-010, AC-018
- [ ] **T4.3** Update the public event page to link the organizer name and render the verified badge only when eligible. (FR-006, FR-009, NFR-009) — AC-008, AC-009, AC-018

## Phase P5 — Organizer and admin UI

- [ ] **T5.1** Create /organizer/profile with form hydration, shared validation, field errors, slug explanation, save, publish, unpublish, and public preview link. (FR-002, FR-003, FR-004, FR-010, NFR-001, NFR-002, NFR-004, NFR-005, NFR-009) — AC-001, AC-002, AC-003, AC-004, AC-005, AC-018
- [ ] **T5.2** Create /organizer/verification showing status, private form, pending state, rejection reason, withdraw, and reapply guidance. (FR-007, FR-010, NFR-001, NFR-004, NFR-005, NFR-009) — AC-011, AC-012, AC-015, AC-018
- [ ] **T5.3** Create /admin/verifications with pending queue, evidence, approve/reject/revoke controls, required reasons, loading/error states, and audit-safe copy. (FR-008, FR-011, FR-013, NFR-002, NFR-009, NFR-010, NFR-011) — AC-013, AC-014, AC-015, AC-016, AC-018
- [ ] **T5.4** Expose Profile and Verification in the organizer navigation without changing attendee navigation. (FR-002, FR-007, NFR-009) — AC-001, AC-011

## Phase P6 — Verification and evidence

- [ ] **T6.1** Cover slug normalization, reserved names, URL/email/bounds validation, explicit public projection, and badge eligibility. (FR-003, FR-009, FR-010, NFR-004, NFR-011) — AC-003, AC-004, AC-009, AC-010
- [ ] **T6.2** Cover ownership, publish-without-event, slug collision/immutability, one-pending request, stale decision guards, approval/rejection/revocation, audit omissions, and rate limits. (FR-002, FR-004, FR-007, FR-008, FR-011, FR-012, NFR-001, NFR-002, NFR-003, NFR-010) — AC-001, AC-002, AC-005, AC-011, AC-012, AC-014, AC-015, AC-016, AC-017
- [ ] **T6.3** Cover public projection, not-found, badge states, event-page link, editor errors, admin authorization, accessible names, and 360px layout assumptions. (FR-005, FR-006, FR-009, FR-013, NFR-005, NFR-009, NFR-011) — AC-006, AC-007, AC-008, AC-009, AC-010, AC-018
- [ ] **T6.4** Run npm run typecheck, npm run lint, and the full Vitest suite; fix regressions before requesting review. (FR-010, FR-012, NFR-001, NFR-002, NFR-004) — AC-017, AC-018

## Completion rule

A task is checked only when its implementation and linked tests pass. Do not mark the phase complete while any linked acceptance criterion lacks evidence.
