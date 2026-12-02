---
id: BP-010
name: team-roles-and-co-organizers
version: v1
status: proposed
created: 2026-12-01
updated: 2026-12-01
owner: kenule500
source: .sdrive/product/backlog.md
productItems: [BP-010]
---

# Spec: Team Roles and Co-organizers

## Overview

### Problem Statement

An event currently has exactly one person who can operate it. `events.organizerId` is the only ownership signal, and every organizer surface checks it directly: `dashboard.getEventDashboard`, `registrations.getEventRegistrations`, `registrations.checkInAttendee`, and `events.deleteEvent` all throw unless the signed-in user is that one account. A second organizer, an agency account manager, or a door volunteer has no way in. The only workaround is sharing one login, which destroys accountability and puts revenue, attendee email addresses, and event deletion behind the same credential.

BP-010 names the missing capability: agencies do not run events alone. They need per-event roles, an invite flow, and an audit trail. The audit table already exists (`auditLogs`), but it records platform-admin actions only and has no event-team vocabulary. BP-009 (edit/cancel/reschedule) is still in the backlog, so this version grants access to the organizer surfaces that exist today and establishes the role model that future edit endpoints must use.

### Goals

- Let an event owner invite another person by email as a co-organizer or check-in staff member.
- Give each role a small, explicit capability set enforced in Convex, never only in the UI.
- Keep the owner authoritative: only the owner can manage the team or delete the event.
- Make invitations secure by construction: random single-use tokens, stored only as hashes, expiring, revocable, and bound to the invited email.
- Show shared events in the teammate's `/my-events` list with the role they hold.
- Record every invite, acceptance, role change, and removal in the existing audit log.
- Leave every existing event and owner working with no data backfill.

### Non-Goals

- Editing, cancelling, or rescheduling a published event (BP-009). This version only widens access to the organizer surfaces that already exist.
- Ownership transfer, multiple owners, or converting an event into an organization-owned object.
- A public organizer profile, verified badge, or agency-level account (BP-012).
- Per-ticket or per-attendee assignment, staff scheduling, or shift management.
- Platform admin role changes. `users.role` remains separate from event membership.
- In-app notifications or a notification centre. Invite email plus a copyable link is the delivery path.
- Billing, seats, or paid team plans.

### Existing Surface

- `convex/schema.ts` - `events.organizerId` is the sole owner; `auditLogs` stores `actorId`, `action`, `targetType`, `targetId`, and optional metadata.
- `convex/helpers.ts` - `secureQuery` and `secureMutation` inject the authenticated `ctx.user`; `getAuthenticatedUser` resolves the Clerk identity through `users.tokenIdentifier`.
- `convex/dashboard.ts`, `convex/registrations.ts`, `convex/events.ts` - each compares `event.organizerId` with `ctx.user._id` inline; there is no shared access resolver.
- `convex/events.ts` - `getMyEvents` returns only `by_organizer`; `deleteEvent` is owner-only.
- `convex/audit.ts` - `logAdminAction` writes the audit row and `getAuditLogs` is admin-only; the action union has no event-team entries.
- `convex/emailService.ts` - the Mailtrap transport and `EmailTemplate` union already support a generic `invite` template.
- `app/(main)/my-events/[eventId]/page.tsx` - owner-only dashboard with registrations, check-in, CSV export, and delete.
- `app/(main)/my-events/page.tsx` - lists events returned by `getMyEvents`.
- `proxy.ts` - protects `/my-events`, `/create-event`, and `/my-tickets`; a new invite route must be added to the matcher.
- `components/ui` - existing Dialog, Select, Badge, Button, Card, and Tabs primitives are sufficient; no new UI dependency is needed.

## Roles and Permissions

| Capability | Owner | Co-organizer | Check-in staff |
| --- | --- | --- | --- |
| View event dashboard and counts | Yes | Yes | Counts only, no revenue |
| View full attendee records (name, email, QR, status) | Yes | Yes | No - check-in fields only |
| Check attendees in | Yes | Yes | Yes |
| Cancel a registration | Yes | Yes | No |
| Export attendee CSV | Yes | Yes | No |
| View team members and pending invites | Yes | Yes (read-only) | No |
| Invite, resend, revoke, change role, remove member | Yes | No | No |
| Delete the event | Yes | No | No |

The owner is always `events.organizerId`. Ownership is immutable in this version. A member is a row in `eventMembers`; the owner never needs one. An active member with role `co_organizer` or `check_in` is authorized by the shared resolver; everyone else is a non-member.

## User Stories

### US-001: Invite someone to help run my event

As an event owner, I want to invite a teammate by email with a specific role, so that I do not have to share my login.

**Acceptance Criteria:**
- AC-001: Given the owner opens the Team section of an event, they can enter an email, choose Co-organizer or Check-in staff, and send an invitation; the pending invitation then appears with its role and expiry.
- AC-002: Given a successful invitation, Ivent shows the owner a copyable invite link and sends the same link by email; the database stores only a SHA-256 hash of the token, never the token itself.
- AC-014: Given the invite email fails to send, the invitation remains pending and the owner still receives a working copyable link.

### US-002: Accept an invitation with the right account

As an invited teammate, I want to open the link, sign in with the invited email, and join the event, so that access is granted to me and not to whoever holds the link.

**Acceptance Criteria:**
- AC-003: Given a signed-in user whose account email matches the invitation (case-insensitive) and an unexpired pending token, accepting creates an active membership with the invited role and marks the invitation accepted; the same token cannot be accepted a second time.
- AC-004: Given a token that is unknown, expired, revoked, already used, or presented by a user with a different email, acceptance is refused with a clear non-enumerating message and no membership is created; a mismatch does not consume a valid token.

### US-003: Control what each teammate can do

As an event owner, I want to change or remove a teammate's role, so that access matches the work they are doing.

**Acceptance Criteria:**
- AC-005: Given an active member, the owner can change their role between Co-organizer and Check-in staff; the next query or mutation reflects the new role immediately and the audit log records the change.
- AC-006: Given an active member, the owner can remove them; every event-scoped query and mutation denies them on the next request and the audit log records the removal.
- AC-007: Given Check-in staff, they can list check-in fields and check attendees in, but they cannot read attendee email addresses, revenue, the attendee CSV, team management, or delete the event.
- AC-008: Given a Co-organizer, they can view the dashboard and full attendee records, cancel registrations, and check attendees in, but they cannot manage the team or delete the event.
- AC-015: Given a pending invitation, the owner can resend it (which invalidates the previous link and issues a new one) or revoke it (after which the link is refused).

### US-004: Keep access correct for existing events

As a platform operator, I want existing events and non-members to keep the same access they have today, so that adding a team does not widen who can see attendee data.

**Acceptance Criteria:**
- AC-009: Given a signed-in user who is neither the owner nor an active member, every event-scoped organizer query and mutation rejects them with an authorization error, regardless of what the UI renders.
- AC-010: Given an event created before this version, its owner retains every existing capability without a membership row or a data migration.
- AC-011: Given a user who is a member of someone else's event, `/my-events` shows that event with the user's role, while unrelated events stay hidden.

### US-005: Know who changed the team

As an event owner or operator, I want an audit trail of team changes, so that access can be reviewed after the fact.

**Acceptance Criteria:**
- AC-012: Given an invite, resend, revoke, acceptance, decline, role change, or removal, an audit row records the actor, event, action, and non-secret metadata (email and role where relevant); the owner can read the event's recent team activity, and no audit row contains a raw invite token.
- AC-013: Given an email address that is already an active member or already has a pending invitation for the event, a new invitation is refused without creating a duplicate; the existing state stays intact.

## Functional Requirements

- FR-001: The `eventMembers` table MUST store `eventId`, `userId`, `role` (`co_organizer` or `check_in`), `invitedBy`, and timestamps, with indexes for lookup by event and by user; a user MUST have at most one active membership per event.
- FR-002: The `eventInvites` table MUST store `eventId`, normalized `email`, `role`, `tokenHash`, `status` (`pending`, `accepted`, `revoked`, `declined`), `invitedBy`, `expiresAt`, and timestamps, with indexes on `tokenHash`, by event, and by event plus email.
- FR-003: The event owner MUST remain `events.organizerId`; ownership MUST NOT be represented as a membership row and MUST NOT be transferable or removable in this version.
- FR-004: A shared Convex resolver MUST return `owner`, `co_organizer`, `check_in`, or `none` for an event and user, and every event-scoped organizer query or mutation MUST authorize through it rather than comparing `organizerId` inline.
- FR-005: The owner MUST be able to list active members and pending invitations; a Co-organizer MAY read that list but MUST NOT mutate it; Check-in staff MUST NOT read it.
- FR-006: The owner MUST be able to create an invitation for a normalized email and a valid role; the system MUST generate a 256-bit random token, store only its SHA-256 hash, set a seven-day expiry, and enforce one pending invitation per event and email.
- FR-007: A signed-in user whose email matches a pending, unexpired invitation MUST be able to accept it, creating one active membership transactionally; a repeated or concurrent acceptance MUST NOT create a duplicate membership.
- FR-008: The owner MUST be able to resend a pending invitation, rotating its token and expiry, and MUST be able to revoke it; revoked or superseded tokens MUST be refused.
- FR-009: The owner MUST be able to change an active member's role or remove the member; removal MUST take effect for the next request, not on the member's next page refresh only.
- FR-010: `getMyEvents` MUST return events the user owns and events where the user has an active membership, including the viewer's role and enough event data for the existing card.
- FR-011: The event dashboard MUST adapt to the viewer's role: the owner and Co-organizer see the existing dashboard, while Check-in staff see event identity and check-in counts without revenue or attendee email addresses.
- FR-012: `getEventRegistrations` and the check-in mutation MUST authorize through the resolver; Check-in staff MUST receive only check-in fields (name, QR code, status, checked-in timestamp) and Co-organizers MUST retain the full record; registration cancellation MUST be limited to the owner and Co-organizer.
- FR-013: Event deletion and team mutations MUST be limited to the owner; the UI MUST hide those controls from Co-organizers and Check-in staff, but the server check is authoritative.
- FR-014: Every team lifecycle event MUST write an audit row using the existing `auditLogs` table and a new event-team action vocabulary; the owner MUST be able to read a bounded recent-activity list for the event.
- FR-015: Invitation links MUST resolve to a protected `/invite/<token>` page that previews the event, role, and invited email, asks the user to sign in if needed, and offers accept and decline actions; the invite email MUST use the existing Mailtrap transport, and a failed send MUST NOT roll back the invitation.

## Non-Functional Requirements

- NFR-001: Authorization MUST be enforced server-side for every event-scoped query, mutation, and action; hiding a button is never the control.
- NFR-002: Invite tokens MUST be at least 256 bits of cryptographic randomness, stored only as SHA-256 hashes, single-use, expiring after seven days, and never written to logs, audit metadata, URLs beyond the invite link itself, or error messages.
- NFR-003: Invitation creation, resend, and acceptance MUST be rate limited per acting user; the existing `@convex-dev/rate-limiter` setup MUST be extended rather than bypassed.
- NFR-004: Email and role input MUST be validated on the client with Zod and in Convex with argument validators; emails MUST be trimmed and lower-cased, roles MUST be a closed union, and length caps MUST prevent oversized writes.
- NFR-005: Responses to Check-in staff MUST minimize personal data: no attendee email, no revenue, no user id, and no export payload.
- NFR-006: The Team section, invite dialog, and accept page MUST use labelled controls, keyboard-operable dialogs, visible focus, and a layout that works at 360px wide, reusing `components/ui`.
- NFR-007: Team reads MUST use indexes and bounded limits (at most 100 members, 100 pending invites, and 50 activity rows) so an event cannot force a full-table scan.
- NFR-008: This feature MUST NOT add a dependency: token generation and hashing use Node's `crypto`, email uses the existing Mailtrap transport, and the UI uses existing primitives.
- NFR-009: User-controlled values such as event titles and emails MUST render through React escaping; `dangerouslySetInnerHTML` MUST NOT be introduced on the Team, invite, or activity surfaces.
- NFR-010: Invite secrets and email-provider credentials MUST remain server-side environment values; the invite page MUST be served over HTTPS in production with the existing security headers and HSTS policy.

## Security Baseline

| Control | Decision | Implementation |
| --- | --- | --- |
| CON-511 Authentication | REQUIRED | Clerk authenticates; secure queries/mutations and invite actions require a resolved `users` row (NFR-001, NFR-002). |
| CON-512 Authorization | REQUIRED | Shared event-role resolver on every event-scoped endpoint; owner-only mutations (FR-004, FR-013). |
| CON-513 Security Headers | NOT APPLICABLE | No Express/Helmet; `proxy.ts` already sets `X-Frame-Options`, `X-Content-Type-Options`, and `Referrer-Policy`. |
| CON-514 Rate Limiting | REQUIRED | Extend `@convex-dev/rate-limiter` with invite create/resend and accept budgets (NFR-003). |
| CON-515 Input Validation | REQUIRED | Zod on the invite form; Convex validators plus normalized email and closed role union (NFR-004). |
| CON-516 Injection Protection | NOT APPLICABLE | Convex queries are typed and parameterized; no query strings are assembled. |
| CON-517 XSS Protection | REQUIRED | React escaping only; no `dangerouslySetInnerHTML` (NFR-009). |
| CON-518 CSRF Protection | NOT APPLICABLE | State changes are authenticated Convex mutations/actions, not cookie form posts. |
| CON-519 Environment Security | REQUIRED | Mailtrap credentials stay in server env; no token or secret in client bundles or audit rows (NFR-010). |
| CON-520 HTTPS / HSTS | REQUIRED | Production hosting terminates TLS and enforces HSTS; no application change beyond keeping links HTTPS (NFR-010). |

## Edge Cases

- EC-001: The invited email already belongs to an active member. The invitation is refused and the member list is unchanged.
- EC-002: A pending invitation already exists for the same event and email. A second invite is refused; the owner can resend the existing one.
- EC-003: The same token is accepted twice, or two requests race. Exactly one membership exists; the second request either succeeds idempotently for the same user or is refused as used, without duplicating the row.
- EC-004: A signed-in user with a different email opens the link. Access is refused and the valid invitation remains usable by the intended recipient.
- EC-005: The invitation expires while the page is open. Acceptance is refused and the owner must resend.
- EC-006: A member is removed while their dashboard is open. The live query stops returning data and the next mutation is denied.
- EC-007: A member's role changes from Co-organizer to Check-in staff. Revenue and email fields disappear on the next query; previously loaded data is not trusted by the server.
- EC-008: The owner attempts to remove or demote themselves. The mutation refuses because the owner has no membership row.
- EC-009: The invited person has no account yet. They can sign up with the invited email, return to the link, and accept.
- EC-010: The invited person changes their Clerk email after the invite. Acceptance requires the current account email to match; the owner resends to the new address.
- EC-011: A platform admin is also a team member. Platform role and event role remain orthogonal; admin tools are unchanged.
- EC-012: An event predates this feature. It has no membership rows and its owner still passes every check.

## Dependencies

- Clerk authentication and Convex identity (existing).
- `@convex-dev/rate-limiter` (existing) for invite budgets.
- Mailtrap transport in `convex/emailService.ts` (existing) for invite email.
- `components/ui` Dialog, Select, Badge, Button, Card, and Tabs (existing).
- No new package. BP-009 edit/cancel/reschedule is not available in this version; its future endpoints must call the same role resolver.

## Risks

- RISK-001: A missed event-scoped endpoint keeps checking `organizerId` and grants or denies the wrong person. Mitigation: FR-004/AC-009 and a repository audit of every event-scoped function.
- RISK-002: Check-in staff receive attendee PII because the existing registrations query returns full rows. Mitigation: a dedicated check-in projection and NFR-005/AC-007.
- RISK-003: Invite tokens leak through referrers, analytics, logs, or screenshots. Mitigation: hashed storage, no logging, strict referrer policy already in `proxy.ts`, and no token in audit rows.
- RISK-004: Invite email is not delivered or lands in spam, blocking onboarding. Mitigation: the owner always gets a copyable link and can resend (AC-014/AC-015).
- RISK-005: Two concurrent accepts create duplicate memberships. Mitigation: transactional check-and-insert and a code-level uniqueness check (FR-007).
- RISK-006: Extending the `auditLogs.action` union breaks the admin audit filter. Mitigation: additive literals and a test that existing filters still parse.
- RISK-007: BP-009 lands later with new endpoints that bypass the resolver. Mitigation: the plan names the resolver as the required entry point and review checks new event-scoped endpoints against it.

## Assumptions

- The event owner is an individual user and ownership transfer is out of scope.
- Clerk supplies a verified primary email on the identity; the users table stores the current email used for matching.
- Mailtrap is configured in deployed environments; when it is not, invitation creation still succeeds and returns the link.
- The admin audit UI can display new action strings without a schema migration beyond the Convex union.
- No external research was required; this specification is grounded in the repository and the product backlog.

## Open Questions

- Should a Co-organizer be able to invite Check-in staff? This draft keeps all team mutations owner-only for accountability; revisit if agencies ask for delegation.
- Should members be able to leave an event themselves? This draft leaves removal to the owner only.
