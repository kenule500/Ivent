# Technical Plan — Organizer public profile and verified badge (BP-012)

Feature: `organizer-public-profile-and-verified-badge` · Version: v1 · Branch: `feature/BP-012` (base `main`)

## 1. Approach

Add two optional Convex tables: one public organizer profile per user and one private verification-request history. Public responses are explicit allow-lists, never spreads of stored documents. Verification is a manual operator workflow: an organizer submits business details, an admin reviews them, and only an approved, published profile is eligible for the badge.

Four decisions shape the work:

1. **Ownership lives in Convex.** Every organizer-facing function resolves the caller from Clerk with `secureQuery`/`secureMutation`. Profile ownership and admin decisions are checked server-side; no client-supplied user id is trusted.
2. **A single pure domain module owns the rules.** `lib/organizerProfile.ts` holds field bounds, slug syntax, reserved names, URL/email rules, public projections, and badge eligibility. The editor and server call the same rules.
3. **A badge is an operator decision, not a profile flag the organizer can set.** `verificationStatus` only becomes `verified` through the admin approval mutation. Pending, rejected, revoked, unverified, and unpublished profiles never render the badge.
4. **Public pages stay cheap.** `getPublicBySlug` resolves the profile and both event lists in one query, with fixed limits and no per-event fetches.

## 2. Components

| Component | Action | Responsibility | Requirements |
| --- | --- | --- | --- |
| `convex/schema.ts` | modify | Add `organizerProfiles` and `organizerVerificationRequests` tables and indexes | FR-001, FR-003, FR-005, FR-007, NFR-008 |
| `lib/organizerProfile.ts` | create | Shared bounds, slug/URL/email validation, public projections, badge eligibility | FR-003, FR-009, FR-010, NFR-004, NFR-005, NFR-011 |
| `convex/organizerProfiles.ts` | create | Owner read/upsert/publish and single-query public profile | FR-002 to FR-005, FR-010, FR-012, FR-013, NFR-001 to NFR-003, NFR-008, NFR-011 |
| `convex/organizerVerification.ts` | create | Submit, withdraw, admin queue, approve, reject, revoke | FR-007 to FR-013, NFR-001 to NFR-003, NFR-010, NFR-011 |
| `convex/rateLimiter.ts` | modify | Add profile-write and verification-submit fixed windows | FR-012, NFR-003 |
| `convex/audit.ts` | modify | Add profile and verification audit actions without private values | FR-011, NFR-010 |
| `convex/events.ts` | modify | Return an allow-listed organizer summary for the event page | FR-006, FR-009, FR-013, NFR-008, NFR-011 |
| `components/organizers/VerifiedBadge.tsx` | create | Accessible visible badge with SVG title | FR-009, NFR-005, NFR-009 |
| `app/(public)/organizers/[slug]/page.tsx` | create | Public profile route and not-found handling | FR-005, FR-009, FR-013, NFR-008, NFR-009, NFR-011 |
| `components/organizers/OrganizerProfileView.tsx` | create | Identity, links, badge, event cards, empty states | FR-005, FR-009, NFR-005, NFR-009 |
| `app/(main)/organizer/profile/page.tsx` | create | Authenticated editor, publish controls, preview link | FR-002 to FR-004, FR-010, NFR-001, NFR-002, NFR-009 |
| `components/organizers/OrganizerProfileForm.tsx` | create | Client validation, field errors, accessible grouping | FR-002 to FR-004, FR-010, NFR-004, NFR-005, NFR-009 |
| `app/(main)/organizer/verification/page.tsx` | create | Status, request, withdrawal, rejection reason, reapply | FR-007, FR-010, FR-011, NFR-001, NFR-009, NFR-010 |
| `components/organizers/VerificationRequestForm.tsx` | create | Private verification fields and errors | FR-007, FR-010, NFR-004, NFR-005, NFR-009 |
| `app/admin/verifications/page.tsx` | create | Admin-only queue and decision controls | FR-008, FR-011, FR-013, NFR-002, NFR-009, NFR-010, NFR-011 |
| `components/organizers/VerificationQueue.tsx` | create | Approve/reject/revoke with required reasons | FR-008, FR-011, NFR-002, NFR-009, NFR-010 |
| `components/layout/OrganizerNav.tsx` | modify | Expose Profile and Verification links | FR-002, FR-007, NFR-009 |
| `test/organizer-profile/profile-domain.test.ts` | create | Domain unit coverage | FR-003, FR-009, FR-010, NFR-004, NFR-011 |
| `test/organizer-profile/profile-backend.test.ts` | create | Backend authorization, transitions, audit, limits | FR-002, FR-004, FR-007, FR-008, FR-011, FR-012, NFR-001 to NFR-003, NFR-010 |
| `test/organizer-profile/profile-ui.test.tsx` | create | Public projection, badge states, forms, queue accessibility | FR-005, FR-006, FR-009, FR-013, NFR-005, NFR-009, NFR-011 |

## 3. Data Model

### `organizerProfiles`

One optional profile per organizer. New table; no migration or backfill.

| Field | Type | Rules |
| --- | --- | --- |
| `userId` | `Id<"users">` | Owner; at most one profile per user |
| `slug` | `string` | Lowercase kebab-case, 3–60, unique case-insensitively, immutable after first publish |
| `displayName` | `string` | 2–80, plain text |
| `bio` | `string` | 0–500, plain text |
| `logoUrl` | `string?` | HTTPS, max 500 |
| `websiteUrl` | `string?` | HTTPS, max 500 |
| `location` | `object?` | `{ city, country }`, each 2–80 |
| `contactEmail` | `string?` | Public, valid email, max 254 |
| `isPublished` | `boolean` | Defaults false; public visibility switch |
| `publishedAt` | `number?` | First publish timestamp |
| `verificationStatus` | `unverified \| pending \| verified \| rejected \| revoked` | Defaults `unverified`; only admin decisions change it |
| `verifiedAt` | `number?` | Set on approval, cleared on revoke |
| `createdAt`, `updatedAt` | `number` | Timestamps |

Indexes: `by_user(userId)`, `by_slug(slug)`, `by_verification(verificationStatus)`.

### `organizerVerificationRequests`

Private submission and decision history. Never returned by a public query.

| Field | Type | Rules |
| --- | --- | --- |
| `profileId` | `Id<"organizerProfiles">` | Requested profile |
| `userId` | `Id<"users">` | Requesting organizer |
| `legalName` | `string` | 2–120, private |
| `businessEmail` | `string` | Valid email, max 254, private |
| `businessUrl` | `string?` | HTTPS, max 500, private |
| `evidenceNote` | `string` | 20–1,000, private |
| `status` | `pending \| approved \| rejected \| withdrawn` | One pending request per organizer |
| `submittedAt` | `number` | Submission time |
| `reviewedAt` | `number?` | Decision time |
| `reviewedBy` | `Id<"users">?` | Admin reviewer |
| `decisionReason` | `string?` | Required for rejection; private |

Indexes: `by_profile(profileId)`, `by_user(userId)`, `by_status_submitted(status, submittedAt)`.

Convex has no unique index. Slug and per-user uniqueness are enforced by a read-then-write inside each serializable mutation; duplicate-slug and duplicate-profile tests cover the rejection path.

## 4. API Contracts

| Method | Function | Auth | Responsibility |
| --- | --- | --- | --- |
| GET | `organizerProfiles.getMine` | owner | Private profile for the caller or null |
| GET | `organizerProfiles.getPublicBySlug` | public | Allow-listed profile plus 24 upcoming and 12 past events |
| POST | `organizerProfiles.upsert` | owner | Validate, enforce slug rules, save profile, audit |
| POST | `organizerProfiles.setPublished` | owner | Require at least one owned event, toggle visibility, audit |
| GET | `organizerVerification.getMine` | owner | Current private request and status |
| POST | `organizerVerification.submit` | owner | Validate, enforce one pending request, rate-limit, audit |
| POST | `organizerVerification.withdraw` | owner | Withdraw a pending request only |
| GET | `organizerVerification.listForAdmin` | admin | Bounded private queue with status filter |
| POST | `organizerVerification.approve` | admin | Pending request → approved profile, verified timestamp, audit |
| POST | `organizerVerification.reject` | admin | Pending request → rejected with required reason, audit |
| POST | `organizerVerification.revoke` | admin | Verified profile → revoked, remove badge, audit |
| GET | `app/organizers/[slug]` | public | Server-rendered public profile or not-found |
| GET | `app/organizer/profile` | owner | Profile editor and publish controls |
| GET | `app/organizer/verification` | owner | Verification status and request form |
| GET | `app/admin/verifications` | admin | Verification review queue |

## 5. Security

- All organizer functions use `secureQuery`/`secureMutation`; admin queue and decisions use `requireAdmin`.
- Ownership is checked against the resolved Clerk user; IDs in arguments never establish ownership.
- Public projections are explicit allow-lists. Legal name, business email, evidence note, decision reason, and reviewer identity stay private.
- Validate every field server-side with shared bounds and HTTPS/email rules; reject reserved and duplicate slugs.
- Apply fixed-window limits: 10 profile writes/minute and 3 verification submissions/hour per user.
- Render organizer copy through React text escaping; no `dangerouslySetInnerHTML`.
- Reject decisions unless the request is still pending, preventing stale approvals after withdrawal.

## 6. Performance

- `getPublicBySlug` performs one profile lookup plus at most two bounded event queries, then splits and limits in memory.
- Event cards use a fixed projection and cause no per-event query.
- The admin queue is bounded to 100 rows and indexed by status and submission time.
- Profile saves patch one document; verification decisions patch one request and one profile atomically.

## 7. Dependencies

| Dependency | Type | Change | Notes |
| --- | --- | --- | --- |
| Convex | library | no change | Schema, functions, indexes, transactions |
| Clerk | service | no change | Existing identity |
| `@convex-dev/rate-limiter` | library | update | New fixed-window buckets |
| `convex/helpers.ts` | internal | no change | Auth wrappers and `requireAdmin` |
| `convex/audit.ts` | internal | update | New audit actions |
| Next.js App Router | library | no change | Public and authenticated pages |
| Vitest + Testing Library | library | no change | Domain, backend, and UI coverage |

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| Badge appears without a real review | Single approval transition and eligibility checks in every renderer |
| Private verification data leaks publicly | Explicit projections and response-shape tests |
| Slug collision overwrites another profile | Read-then-write uniqueness inside the mutation and duplicate tests |
| Publishing creates empty profiles | Require an owned event and validate fields before publish |
| Manual review stalls | Oldest-first admin queue, status filter, and operator runbook |

## 9. Verification Operator Process

1. Organizer submits legal name, business email, business URL, and evidence note.
2. Admin confirms the business email domain matches the supplied business URL where one exists, and that the evidence note identifies a real operating entity.
3. Admin approves only when the identity is credible; otherwise rejects with a reason the organizer can act on.
4. Verification can be revoked later with a reason; revocation removes the badge immediately but keeps the audit history.

## 10. Test Strategy

- **Domain unit tests:** slug normalization and reserved names, URL/email/bounds validation, public projection, badge eligibility.
- **Backend tests:** ownership denial, publish-without-event, slug collision and immutability, one-pending request, stale decisions, approval/rejection/revocation, audit field omissions, and both rate limits.
- **UI tests:** public profile projection and not-found, badge states, event-page link, editor errors, admin authorization, accessible names, and keyboard operation.
- **Final gate:** `npm run typecheck`, `npm run lint`, full Vitest suite, and `sdrive verify`.
