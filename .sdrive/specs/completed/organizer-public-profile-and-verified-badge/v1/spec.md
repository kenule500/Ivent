---
title: Organizer public profile and verified badge
status: ongoing
version: v1
created: 2026-12-10
updated: 2026-12-10
---

# Organizer public profile and verified badge

## Overview

- **Problem Statement**: Organizers currently exist only as a name attached to an event. Attendees cannot browse an organizer's other events, and there is no trustworthy way to distinguish a real, accountable organizer from an anonymous account. A self-asserted badge would be worse than no badge: it would imply a review that never happened.
- **Proposed Solution**: Give each organizer an optional public profile with a stable URL, bio, logo, website, location, and a list of their upcoming and past events. Add an operator-reviewed verification workflow: an organizer submits business details, an admin approves or rejects the request, and only an approved, published profile displays a "Verified organizer" badge on the profile and its event pages.
- **Target Audience**: Organizers who want a credible public presence; attendees deciding whether an event and its organizer are trustworthy; admins who review verification requests.
- **Assumptions**:
  - The confirmed feature name is `organizer-public-profile-and-verified-badge`; it targets Product Plan item **BP-012** and merges into `main` from `feature/BP-012`.
  - BP-011 (post-event report) is still backlog. It is a product-sequencing dependency, not a runtime dependency: this feature reads no report data, so profile and verification can ship independently.
  - Verification is a manual operator process. No KYC vendor, automated domain check, document upload, or government-ID validation is introduced. Admins review the submitted business details and evidence note.
  - A profile is public only when the organizer explicitly publishes it. Unpublished profiles are visible only to their owner and admins.
  - Publishing requires at least one event owned by the organizer. This prevents empty public profiles and gives the page something useful to show.
  - Public profile URLs are `/organizers/<slug>`. Slugs are lowercase kebab-case, 3-60 characters, unique, and immutable after first publish.
  - Profile fields: display name (2-80), bio (0-500), HTTPS logo URL (optional, max 500), HTTPS website URL (optional, max 500), city/country (optional, 2-80 each), public contact email (optional, valid, max 254).
  - Verification request fields: legal name (2-120), business email (valid, max 254), business URL (optional HTTPS, max 500), evidence note (20-1,000). These fields are private to admins and the requesting organizer.
  - An organizer has at most one pending verification request. A rejected or revoked organizer may reapply, subject to rate limits.
  - Admin rejection and revocation require a reason (3-500). The reason is shown to the organizer but is not public.
  - The public page shows at most 24 upcoming events and 12 past events, ordered by start date, in one query.
  - The badge is shown only when `isPublished` is true and `verificationStatus` is `verified`. It is a text label with an accessible name, not colour alone.
  - No new environment variables, secrets, paid services, or HTTP headers are introduced.

- **Out of Scope**:
  - Automated identity, domain, or business-registration verification; KYC vendors; document or image uploads.
  - Paid verification, verification tiers, or a public verification-application form.
  - Organizer followers, reviews, ratings, messaging, or a public attendee list.
  - Custom domains for organizer pages (BP-006).
  - Post-event reports, attendance analytics, or funnel data (BP-011).
  - Editing an event from the public profile, or showing unpublished/draft events.
  - Multi-language profile copy (BP-014).
  - Public search or sitemap generation for organizer profiles.

## User Stories

### US-001: Build and publish an organizer profile

As an organizer, I want a public profile with my identity and events, so that attendees can learn who I am and find my other events.

**Acceptance Criteria:**

- AC-001: Given a signed-in organizer, when they create or update their profile with valid fields, then the profile is persisted to their own account, the editor shows the saved values, and an audit entry records the change without storing the bio body, contact email, or verification evidence.
- AC-002: Given a caller who is not the profile owner and not an admin, when they attempt to read or mutate the private profile, then the request is rejected with the standard access-denied error and no data is changed or returned.
- AC-003: Given a proposed profile, when the display name, slug, bio, logo URL, website URL, location, or contact email violates its type, length, format, or HTTPS rule, then the save is rejected with a field-level message and no partial profile is written.
- AC-004: Given a proposed slug, when it is malformed, reserved, already used by another profile, or the owner is changing the slug after first publish, then the save is rejected and the existing slug is unchanged.
- AC-005: Given an owner with at least one event, when they publish or unpublish their profile, then the public visibility changes immediately and an audit entry records the action; publishing with no owned event is rejected.

### US-002: See a trustworthy public organizer page

As an attendee, I want to view an organizer's profile and verified status, so that I can decide whether to trust and follow their events.

**Acceptance Criteria:**

- AC-006: Given a published profile, when an attendee opens `/organizers/<slug>`, then they see the display name, bio, logo, website, location, public contact email when set, verification badge when eligible, up to 24 upcoming events, and up to 12 past events, with no draft or deleted events.
- AC-007: Given an unpublished or unknown slug, when an attendee opens the public URL, then the page returns not-found and exposes no private profile fields.
- AC-008: Given an event whose organizer has a published profile, when an attendee views the event page, then the organizer name links to that profile and the verified badge appears only when the profile is verified.
- AC-009: Given a profile with `verificationStatus = verified` but `isPublished = false`, or a profile with any non-verified status, when any public surface renders the organizer, then no verified badge is shown.
- AC-010: Given any public profile or event response, when it is inspected, then it contains only the public projection: no legal name, business email, evidence note, decision reason, admin identity, or internal verification identifiers.

### US-003: Request and review verification

As an organizer, I want to request verification; as an admin, I want to approve, reject, or revoke it, so that the badge means a person actually reviewed the organizer.

**Acceptance Criteria:**

- AC-011: Given an organizer without a pending request, when they submit valid legal name, business email, optional business URL, and an evidence note, then a pending request is created, the profile status becomes pending, and an audit entry records the submission without the private values.
- AC-012: Given an organizer with a pending request, when they submit again, then the second request is rejected and the first remains pending; the organizer may withdraw the pending request instead.
- AC-013: Given an admin opens the verification queue, when pending requests exist, then only an admin or super-admin can list them, and the queue shows the profile, legal name, business email, business URL, evidence note, and submission time.
- AC-014: Given a pending request, when an admin approves it, then the request becomes approved, the profile becomes verified with a verification timestamp, the badge becomes eligible, and an audit entry records the decision.
- AC-015: Given a pending request, when an admin rejects it with a reason, then the request becomes rejected, the profile becomes rejected, no badge is shown, and the organizer sees the reason; the organizer may reapply.
- AC-016: Given a verified profile, when an admin revokes verification with a reason, then the profile becomes revoked, the badge disappears from all public surfaces immediately, and an audit entry records the revocation.
- AC-017: Given an organizer or admin exceeds the profile-write or verification-submit limit, when they retry inside the window, then the request is rejected with the generic retry message and nothing is written.
- AC-018: Given a keyboard-only or screen-reader user, when they use the profile editor, verification form, admin queue, public profile, or badge, then every control has a programmatic label, focus is visible, errors are announced and linked, the badge has a text alternative, and the layout remains usable at 360px in dark mode.

## Functional Requirements

- **FR-001**: The schema MUST add optional `organizerProfiles` and `organizerVerificationRequests` tables. Existing users and events MUST remain valid without a migration or backfill.
- **FR-002**: An authenticated organizer MUST be able to read and upsert only their own profile. Admins MAY read any profile for review but MUST NOT edit an organizer's public copy on their behalf.
- **FR-003**: Profile slugs MUST be lowercase kebab-case, 3-60 characters, unique across profiles, checked case-insensitively, and MUST be immutable after the first publish.
- **FR-004**: Publishing MUST require at least one event owned by the organizer; unpublishing MUST hide the public page without deleting the profile or its verification history.
- **FR-005**: The public profile query MUST return the safe public projection plus at most 24 upcoming and 12 past events owned by that organizer, in one query with no per-event round trip.
- **FR-006**: The public event page MUST link the organizer name to the published profile and MUST render the verified badge only under the rules in FR-009.
- **FR-007**: An organizer MUST be able to submit one pending verification request, withdraw it, and reapply after a rejection or revocation; a second pending submission MUST be rejected.
- **FR-008**: An admin or super-admin MUST be able to list pending requests and approve, reject, or revoke verification. Rejection and revocation MUST require a reason.
- **FR-009**: The verified badge MUST render only for a published profile whose verification status is `verified`; pending, rejected, revoked, unverified, and unpublished profiles MUST NOT show it.
- **FR-010**: All Convex arguments MUST use `convex/values`; server-side validation MUST enforce type, length, format, HTTPS, slug syntax, reserved slugs, and ownership. Client validation MUST mirror the same rules.
- **FR-011**: Profile, publish, verification submission, withdrawal, approval, rejection, and revocation events MUST write audit entries that identify the actor and action but do not contain bio text, contact email, legal name, business email, evidence note, or decision reason.
- **FR-012**: Profile writes MUST be limited to 10 per minute per user and verification submissions to 3 per hour per user through `@convex-dev/rate-limiter`; an exceeded limit MUST return a generic retry message and persist nothing.
- **FR-013**: Public queries and event-page projections MUST omit all private verification fields and MUST NOT expose admin identities, review notes, or internal request identifiers.

## Non-Functional Requirements

- **NFR-001**: Every profile and verification function MUST use `secureQuery`/`secureMutation`, or `requireAdmin` for admin-only reads and decisions, so a Clerk identity is required and no client-supplied user id is trusted.
- **NFR-002**: Authorization MUST be enforced in Convex: owners may change only their own profile; only admins and super-admins may list requests or decide verification.
- **NFR-003**: Rate limiting MUST use the existing `@convex-dev/rate-limiter` component with fixed windows of one minute for profile writes and one hour for verification submissions.
- **NFR-004**: Server validation MUST reject blank, overlong, malformed, non-HTTPS, control-character, reserved-slug, duplicate-slug, and cross-owner inputs before any write.
- **NFR-005**: Display names, bios, locations, websites, event titles, and badge labels MUST render as text through React's default escaping. No `dangerouslySetInnerHTML` or HTML interpretation may be introduced.
- **NFR-006**: The feature MUST NOT add environment variables, secrets, tokens, or `.env` files; existing Clerk and Convex configuration remains the only server configuration.
- **NFR-007**: The feature MUST be served over the existing production HTTPS deployment; no new transport or HSTS configuration is introduced.
- **NFR-008**: The public profile page MUST load the profile and its event lists in one query, with fixed limits and no unbounded query or per-event fetch.
- **NFR-009**: The editor, verification form, admin queue, public page, and badge MUST be keyboard-operable and accessible: programmatic labels, fieldset/legend for grouped controls, announced and linked errors, visible focus, a text alternative for the badge, and a usable 360px dark-mode layout.
- **NFR-010**: Verification decisions and profile changes MUST be recorded in the existing append-only audit log, and the audit entry MUST NOT contain the private values listed in FR-011.
- **NFR-011**: Private verification data MUST be readable only by the requesting organizer and admins; public projections MUST be explicit allow-lists, not spreads of the stored document.

## Edge Cases

- **EC-001**: Two organizers try to claim the same slug at the same time; the second write is rejected without corrupting the first profile.
- **EC-002**: An organizer changes their display name after verification; the verified status remains, but the public page shows the new name and the audit records the change.
- **EC-003**: An organizer unpublishes while a verification request is pending; the request remains reviewable, but no badge or public page is shown until republished.
- **EC-004**: An admin approves a request after the organizer withdrew it; the stale decision is rejected and no status changes.
- **EC-005**: An organizer with no events tries to publish; the action is rejected with a message explaining the event requirement.
- **EC-006**: An organizer's only event is deleted after publishing; the profile remains stored but the public page shows an honest empty state and no verification is implied.
- **EC-007**: A profile is verified and then the organizer changes their website to an invalid URL; the save is rejected and the verified status is unchanged.
- **EC-008**: A public request asks for a profile whose slug was changed before first publish; only the current slug resolves and the old slug returns not-found.
- **EC-009**: A rate-limited verification submission arrives while a request is already pending; the generic limit response is returned and the pending request is untouched.
- **EC-010**: An admin rejects a request with a reason containing HTML; the organizer sees the reason as text.

## Dependencies

- **Convex** — schema, queries, mutations, indexes, and audit writes.
- **Clerk** — existing identity for organizers and admins.
- **@convex-dev/rate-limiter** — profile-write and verification-submit limits.
- **convex/helpers.ts** — existing `secureQuery`, `secureMutation`, and `requireAdmin` patterns.
- **convex/audit.ts** — existing append-only audit log and admin audit view.
- **Existing event page and design system** — organizer name link, badge, cards, form controls.

## Risks

- **RISK-001**: A self-asserted badge would damage trust; mitigated by making every badge conditional on an admin-approved request and covering unpublished/pending/rejected/revoked states.
- **RISK-002**: Verification evidence is sensitive business data; mitigated by private tables, explicit public projections, admin-only queries, and audit entries that omit the values.
- **RISK-003**: Slug collisions or post-publish slug edits break public links; mitigated by uniqueness checks, reserved names, and immutability after first publish.
- **RISK-004**: Public profile queries could become unbounded or N+1; mitigated by fixed event limits and a single profile query.
- **RISK-005**: Organizer copy is user-generated and could inject markup; mitigated by React text rendering and no HTML interpretation.
- **RISK-006**: Manual review can stall or be inconsistent; mitigated by a queue, required decision reasons, audit history, and an explicit operator process documented in the plan.

## Security Baseline

- **CON-511 Authentication**: all profile and verification functions require a resolved Clerk identity.
- **CON-512 Authorization**: ownership checks for organizers; `requireAdmin` for the queue and decisions.
- **CON-514 Input validation**: Convex validators plus shared domain rules for every field and slug.
- **CON-515 Output escaping**: React text rendering only; no `dangerouslySetInnerHTML`.
- **CON-517 Rate limiting**: 10 profile writes/minute and 3 verification submissions/hour per user.
- **CON-519 Secret hygiene**: no new secrets, tokens, or environment variables.

## Success Metrics

- An organizer can create, publish, verify, and display a profile without admin intervention except the verification decision.
- A public profile and its event lists load in one query.
- No public surface exposes private verification fields.
- All acceptance criteria have automated coverage before review.
