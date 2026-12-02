# Tasks: Team Roles and Co-organizers

**Feature:** team-roles-and-co-organizers  
**Version:** v1  
**Plan:** `.sdrive/specs/ongoing/team-roles-and-co-organizers/v1/plan.md`

Tasks are ordered. Complete each phase before starting the next. Requirements in brackets trace back to `spec.json` and `traceability.json`.

## Phase P1 - Data model and access foundation

Dependency: none. Outcome: the role model and resolver exist and every current organizer endpoint uses them.

- [x] **T1.1 Add membership and invitation tables** [FR-001, FR-002, FR-003, FR-014]
  Extend `convex/schema.ts` with `eventMembers` and `eventInvites`, their indexes, the role and status literals, and additive event-team audit actions. Add the `by_target` index to `auditLogs`. Keep `events` and `users` unchanged.
- [x] **T1.2 Create the shared event access resolver** [FR-004, NFR-001]
  Add `convex/eventAccess.ts` with the role union, capability map, `resolveEventAccess`, `requireEventCapability`, and `assertOwner`. Treat `events.organizerId` as owner and an active `eventMembers` row as member access. Deny non-members with one non-enumerating error.
- [x] **T1.3 Route dashboard and my-events through the resolver** [FR-010, FR-011, NFR-001]
  Update `getEventDashboard` and `getMyEvents` to authorize through the resolver, return the viewer role, include shared events, and redact revenue for check-in staff.
- [x] **T1.4 Route attendee and check-in endpoints through the resolver** [FR-012, NFR-005]
  Update `getEventRegistrations`, `cancelRegistration`, and `checkInAttendee`. Owner and co-organizer keep full records; check-in staff receive only name, QR code, status, and checked-in timestamp, with no email or user id.
- [x] **T1.5 Keep deletion and team mutations owner-only** [FR-013, FR-014]
  Guard `deleteEvent` and every team mutation with the owner role, and emit an audit row for each successful destructive or membership action.

## Phase P2 - Invitation lifecycle

Dependency: P1. Outcome: invitations can be created, delivered, accepted, declined, resent, and revoked without exposing tokens.

- [x] **T2.1 Implement invite records, rotation, and revocation** [FR-002, FR-006, FR-008, FR-014, NFR-002, NFR-004]
  Add internal mutations that create, resend, and revoke invitations: normalize email, enforce one pending invite per event and email, store only the SHA-256 hash of a 256-bit token, set a seven-day expiry, rotate on resend, and audit each change without the token.
- [x] **T2.2 Add invite actions and email delivery** [FR-006, FR-007, FR-015, NFR-002, NFR-004]
  Create `convex/eventTeamNode.ts` with Node actions for create, resend, preview, accept, and decline. Accept requires the signed-in user's current email to match, creates exactly one membership transactionally, marks the invitation accepted, and never consumes a token on an email mismatch. Send through the existing Mailtrap transport and return the link even when delivery fails.
- [x] **T2.3 Add team queries and member management** [FR-005, FR-009, FR-013, FR-014]
  Add `getTeam`, `getActivity`, `updateMemberRole`, and `removeMember`. Owner and co-organizer may read the team; only the owner may change a role, remove a member, or revoke an invite. Enforce one membership per event and user and audit each change.
- [x] **T2.4 Extend rate limiting for invite traffic** [NFR-003]
  Add invite create/resend and accept buckets to `convex/rateLimiter.ts` and consume them from the internal writes and accept path. Keep rejected attempts counted so a retry cannot bypass the budget.

## Phase P3 - Team and invite interfaces

Dependency: P2. Outcome: owners can manage a team, invitees can join, and each role sees the right organizer surface.

- [x] **T3.1 Build the event Team panel** [FR-005, FR-014, NFR-006, NFR-007]
  Add a Team tab to the event dashboard with owner and members, role badges, pending invitations, expiry, and a bounded recent-activity list. Render it for owner and co-organizer, with management controls only for the owner.
- [x] **T3.2 Build the invite and member controls** [FR-006, FR-008, FR-009, NFR-004, NFR-006]
  Add an invite dialog with email and role, a copyable link, resend and revoke actions, a role selector, and a confirmed remove action. Validate with Zod, show server errors, and keep dialogs keyboard and screen-reader accessible.
- [x] **T3.3 Build the invite acceptance page** [FR-015, NFR-002, NFR-006, NFR-009]
  Add `/invite/[token]` with preview, signed-out sign-in prompt, email-mismatch, expired, revoked, used, accept, and decline states. Protect the route in `proxy.ts` and render all event data through React escaping only.
- [x] **T3.4 Make organizer surfaces role-aware** [FR-010, FR-011, FR-012, NFR-005]
  Show owned and shared events with role badges on `/my-events`. Owner and co-organizer keep the dashboard; check-in staff get the check-in workspace with counts and the minimal attendee projection, and never see revenue, email, CSV, delete, or team controls.

## Phase P4 - Security and verification

Dependency: P3. Outcome: validation, secret handling, bounds, accessibility, and static checks are complete.

- [x] **T4.1 Centralize invite validation** [NFR-004]
  Add a shared Zod schema for invite email and role, cap lengths, trim and lower-case email input, and mirror the same constraints in Convex validators.
- [x] **T4.2 Harden secret and audit handling** [NFR-002, NFR-008, NFR-009, NFR-010]
  Keep tokens and Mailtrap credentials server-side, ensure no token reaches logs, client props, or audit metadata, and verify the existing security headers and HTTPS/HSTS assumptions cover the invite route.
- [x] **T4.3 Bound and index team reads** [NFR-007]
  Use the new indexes and explicit `take()` limits for members, pending invites, and activity; confirm no team query performs an unbounded collect.
- [x] **T4.4 Polish accessibility and responsive layout** [NFR-006]
  Label every control, keep focus visible and contained in dialogs, support Escape and keyboard activation, and check the Team and invite pages at 360px and desktop widths.
- [x] **T4.5 Run governance and static verification** [NFR-001, NFR-003, NFR-004, NFR-005]
  Run `node .sdrive/scripts/validate-governance.js`, `npx sdrive verify team-roles-and-co-organizers`, `npx tsc --noEmit`, ESLint on touched files, and the manual responsive check. Do not author or run tests.

## Definition of Done

- Every task above is checked and its requirement coverage is reflected in `traceability.json`.
- `sdrive verify` reports no missing components, entities, routes, or schema fields.
- `validate-governance` passes for the feature.
- `tsc --noEmit` and lint pass.
- The owner, co-organizer, check-in, non-member, expired-invite, and email-mismatch paths have been exercised manually.
- No token appears in audit metadata, logs, or client-visible props beyond the one-time invite link.
