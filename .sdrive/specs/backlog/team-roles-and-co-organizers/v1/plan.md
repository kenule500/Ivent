# Technical Plan: Team Roles and Co-organizers

**Feature:** team-roles-and-co-organizers  
**Version:** v1  
**Specification:** `.sdrive/specs/backlog/team-roles-and-co-organizers/v1/spec.md`  
**Branch:** `feature/team-roles-and-co-organizers`

## 1. Context

Today `events.organizerId` is the only ownership signal. Four surfaces compare it inline: `dashboard.getEventDashboard`, `registrations.getEventRegistrations`, `registrations.checkInAttendee`, and `events.deleteEvent`. `events.getMyEvents` reads only the `by_organizer` index. There is no membership table, no invite table, and no event-team vocabulary in `auditLogs`.

This plan adds membership beside ownership rather than replacing it. The owner stays `events.organizerId`; a member is a row in `eventMembers`. A single resolver becomes the authorization entry point for every event-scoped organizer function. Invitations are stored as hashed tokens with a seven-day expiry. Existing events need no migration: no membership row means only the owner has access.

## 2. Architecture

### 2.1 Access resolver

Create `convex/eventAccess.ts`:

- `export type EventRole = "owner" | "co_organizer" | "check_in";`
- `export type EventCapability = "view_dashboard" | "view_registrations" | "view_check_in_fields" | "check_in" | "cancel_registration" | "export_csv" | "view_team" | "manage_team" | "delete_event";`
- `resolveEventAccess(ctx, eventId, user)` loads the event, returns `{ event, role: "owner" }` when `event.organizerId === user._id`, otherwise looks up `eventMembers` by `by_event_user`, returns the member role when found, and throws a single non-enumerating error otherwise.
- `requireEventCapability(ctx, eventId, user, capability)` calls the resolver, checks the role against a static capability map, and returns `{ event, role }`.
- `assertOwner(access)` for team, delete, and invite-management paths.

Error text must not reveal whether the event exists. Use `Event not found or access denied.` for every denial.

### 2.2 Invitation actions

`convex/eventTeamNode.ts` holds Node actions (`"use node"`) that need `node:crypto` and the email transport. Actions do orchestration only; every read or write runs through an internal query or mutation, and each internal mutation authenticates the caller with `getAuthenticatedUser(ctx)` before checking ownership.

Flow for create:

1. Action authenticates the caller through an internal query that returns the user and confirms owner access.
2. Action generates 32 random bytes, base64url encodes the token, hashes it with SHA-256, and calls `internal.eventTeam.createInviteInternal`.
3. Internal mutation re-authenticates, re-checks owner access, normalizes the email, enforces one active member and one pending invite, inserts the row, and writes the audit entry.
4. Action builds `/invite/<token>` from the configured site URL, calls the existing Mailtrap transport, and returns `{ inviteId, url, emailSent }`. A send failure is caught and returned as `emailSent: false`; the invitation remains valid.

Accept, decline, resend, and preview use the same split. `previewInvite` is the only unauthenticated action; it returns the event title, date, role, and a masked invited email, never the full email or any attendee data.

### 2.3 UI composition

The existing event dashboard gains a `Team` tab. `components/event-team/team-panel.tsx` renders members, pending invitations, and recent activity. `components/event-team/invite-dialog.tsx` owns the invite, resend, revoke, role-change, and remove flows. A new `app/(public)/invite/[token]/page.tsx` handles the invitation landing states. No new state library or package is introduced; existing `hooks/useConvexQuery.ts` and `components/ui` primitives are reused.

## 3. Data Model

### 3.1 `eventMembers` (create)

| Field | Type | Notes |
| --- | --- | --- |
| `eventId` | `Id<"events">` | Required |
| `userId` | `Id<"users">` | Required |
| `role` | `"co_organizer" | "check_in"` | Closed union |
| `invitedBy` | `Id<"users">` | Owner who invited them |
| `createdAt` | `number` | `Date.now()` |
| `updatedAt` | `number` | Updated on role change |

Indexes: `.index("by_event", ["eventId"])`, `.index("by_user", ["userId"])`, `.index("by_event_user", ["eventId", "userId"])`.

Convex has no unique constraint. The internal mutation queries `by_event_user` and refuses a duplicate insert. `by_user` powers `/my-events`; `by_event` powers the team list.

### 3.2 `eventInvites` (create)

| Field | Type | Notes |
| --- | --- | --- |
| `eventId` | `Id<"events">` | Required |
| `email` | `string` | Trimmed and lower-cased |
| `role` | `"co_organizer" | "check_in"` | Closed union |
| `tokenHash` | `string` | SHA-256 hex, never the token |
| `status` | `"pending" | "accepted" | "revoked" | "declined"` | Required |
| `invitedBy` | `Id<"users">` | Owner |
| `expiresAt` | `number` | `Date.now() + 7 days` |
| `acceptedAt` | `number` | Optional |
| `acceptedBy` | `Id<"users">` | Optional |
| `revokedAt` | `number` | Optional |
| `lastSentAt` | `number` | Optional |
| `createdAt`, `updatedAt` | `number` | Required |

Indexes: `.index("by_tokenHash", ["tokenHash"])`, `.index("by_event", ["eventId"])`, `.index("by_event_email", ["eventId", "email"])`.

### 3.3 `auditLogs` (update)

Extend the `action` union with additive literals:

- `event_team.invite_created`
- `event_team.invite_resent`
- `event_team.invite_revoked`
- `event_team.invite_accepted`
- `event_team.invite_declined`
- `event_team.member_role_changed`
- `event_team.member_removed`

All seven use `targetType: "event"` and `targetId: eventId` so one indexed query can read the event's team activity. Metadata carries `email` and `role` only. Add `.index("by_target", ["targetType", "targetId", "createdAt"])` to `auditLogs`.

Add `logEventTeamAction` in `convex/audit.ts` that wraps the existing insert with a typed action and target. Keep `logAdminAction` and the admin query unchanged.

### 3.4 Unchanged tables

`events`, `users`, `registrations`, and `tickets` are unchanged. Ownership remains `events.organizerId`; no backfill or migration runs.

## 4. Role Rules

| Capability | Owner | Co-organizer | Check-in staff |
| --- | --- | --- | --- |
| Dashboard | Full | Full | Counts without revenue |
| Full attendee records | Yes | Yes | No |
| Check-in fields and check-in | Yes | Yes | Yes |
| Cancel registration | Yes | Yes | No |
| CSV export | Yes | Yes | No |
| View team and activity | Yes | Yes, read-only | No |
| Invite, resend, revoke, role, remove | Yes | No | No |
| Delete event | Yes | No | No |

The owner has no `eventMembers` row and cannot be demoted or removed. A platform admin has no implicit event access.

## 5. Endpoint Changes

### Modified

| Endpoint | Change |
| --- | --- |
| `dashboard.getEventDashboard` | Resolve role; return `viewerRole`; zero revenue fields for `check_in`. |
| `registrations.getEventRegistrations` | Resolve role; owner/co-organizer get full rows; check-in gets a projection of `name`, `qrCode`, `status`, `checkedInAt`. |
| `registrations.cancelRegistration` | Allow owner and co-organizer; deny check-in. |
| `registrations.checkInAttendee` | Allow all three roles. |
| `events.deleteEvent` | Owner only via `assertOwner`. |
| `events.getMyEvents` | Union of `by_organizer` and `by_user` memberships with `viewerRole`. |

### Added

| Endpoint | Access | Behavior |
| --- | --- | --- |
| `eventTeam.getTeam` | Owner, co-organizer | Members, pending invites, viewer role, bounded limits. |
| `eventTeam.getActivity` | Owner, co-organizer | Last 50 audit rows for the event. |
| `eventTeam.updateMemberRole` | Owner | Change `co_organizer`/`check_in`; audit. |
| `eventTeam.removeMember` | Owner | Delete membership; audit. |
| `eventTeam.revokeInvite` | Owner | Mark revoked; audit. |
| `eventTeamNode.createInvite` | Owner | Token, hash, insert, email, copy link. |
| `eventTeamNode.resendInvite` | Owner | Rotate token and expiry, invalidate old link, email. |
| `eventTeamNode.previewInvite` | Public with token | Event title/date, role, masked email. |
| `eventTeamNode.acceptInvite` | Signed-in | Email match, transactional membership, mark accepted. |
| `eventTeamNode.declineInvite` | Signed-in | Email match, mark declined. |

## 6. Invitation Semantics

- Token: 32 bytes from `randomBytes`, base64url. Only SHA-256 hex is stored.
- Expiry: seven days from creation or resend.
- One pending invitation per event and normalized email. A duplicate is refused; the owner can resend the existing one.
- Resend rotates `tokenHash`, `expiresAt`, `lastSentAt`, and status back to `pending`. The previous link stops working.
- Revoke sets status `revoked` and `revokedAt`. Any later accept is refused.
- Accept requires `invite.status === "pending"`, `expiresAt > Date.now()`, and the signed-in user's current email to equal `invite.email` case-insensitively. A mismatch does not change the invite.
- Acceptance inserts one `eventMembers` row and updates the invite to `accepted` in the same mutation. Convex mutation serializability plus the `by_event_user` check prevents duplicates.
- If the user already has a membership, acceptance succeeds idempotently for the same user without inserting a second row.
- Decline is allowed only for the matching signed-in email and leaves no membership.

## 7. UI Behavior

### Team tab

- Visible to owner and co-organizer. Check-in staff do not see the tab.
- Owner sees `Invite`, role selector, resend, revoke, and remove controls.
- Co-organizer sees members, roles, pending invites, and activity without mutation controls.
- Empty state explains that only the owner can invite.
- A bounded activity list shows action label, actor name, target email, and relative time.

### Invite dialog

- Email + role fields validated with the shared Zod schema.
- On success, show the copy link immediately, plus `Email sent` or `Email could not be sent - copy the link instead`.
- Resend requires confirmation because it invalidates the current link.
- Remove requires confirmation and names the member.

### Invite page

- `proxy.ts` adds `/invite(.*)` to the protected matcher and preserves the full path through sign-in.
- Signed-out: event preview plus `Sign in to accept`.
- Signed-in with matching email: Accept and Decline.
- Signed-in with different email: explain the mismatch and offer sign-out; do not call accept.
- Expired, revoked, used, or unknown: one non-enumerating message.

### Role-aware organizer surfaces

- `/my-events` shows `Owner`, `Co-organizer`, or `Check-in` badges. Only owned or member events appear.
- Owner/co-organizer dashboard keeps registrations, revenue, CSV, cancel, and check-in.
- Check-in staff see event identity, checked-in count, scanner, and the minimal attendee list; no revenue, email, CSV, delete, or team controls.

## 8. Security Baseline

| Control | Plan measure |
| --- | --- |
| CON-511 Authentication | Every query/mutation uses `secureQuery`/`secureMutation` or internal auth; Node actions authenticate before any write. |
| CON-512 Authorization | `resolveEventAccess` on every event-scoped function; owner-only team/delete; co-organizer read-only team. |
| CON-514 Rate limiting | New invite create/resend and accept budgets consumed per user in internal writes. |
| CON-515 Input validation | Shared Zod schema plus Convex validators; email normalized; role closed union; length caps. |
| CON-517 XSS | React escaping; no `dangerouslySetInnerHTML`; event title and email rendered as text. |
| CON-519 Env security | Mailtrap credentials and token hashing stay server-side; no token in client props, logs, or audit rows. |
| CON-520 HTTPS/HSTS | Invite URL uses the configured HTTPS site origin in production; existing headers remain. |

CON-513, CON-516, and CON-518 remain not applicable for the reasons recorded in the spec.

## 9. Performance

- Members: `by_event` + `take(100)`.
- Pending invites: `by_event` + `take(100)`, filtered to `pending`.
- Activity: `by_target` + `take(50)`.
- My events: `by_organizer` and `by_user`, then map memberships into event cards; no full-table scan.
- Invite lookup by hash is a single `withIndex("by_tokenHash")` read.

## 10. Compatibility and Rollout

- No migration. Existing events keep working because the resolver falls back to `organizerId`.
- Existing organizer endpoints change authorization but not their happy-path payload for owners.
- The invite route is additive; no existing route changes.
- Rollback is a code revert; new tables can stay empty without affecting old code.

## 11. Risks

| Risk | Mitigation |
| --- | --- |
| Missed endpoint still checks `organizerId` | Resolver migration tasks plus `sdrive verify` and a repository sweep in T4.5. |
| Check-in PII leak through full rows | Allowlisted projection in T1.4; UI gating in T3.4. |
| Token leakage | Hash at rest, no token in audit metadata or logs, masked preview. |
| Concurrent accepts duplicate membership | Single mutation, `by_event_user` lookup, status transition check. |
| Email delivery failure blocks onboarding | Copy link is always returned; email failure does not roll back. |
| Audit union breaks admin filters | Additive literals only; admin query unchanged. |

## 12. Task Summary

| Phase | Tasks | Outcome |
| --- | --- | --- |
| P1 Data model and access foundation | T1.1-T1.5 | Tables, resolver, migrated endpoints, owner guards. |
| P2 Invitation lifecycle | T2.1-T2.4 | Invite records, actions, email, team API, rate limits. |
| P3 Team and invite interfaces | T3.1-T3.4 | Team tab, dialogs, invite page, role-aware surfaces. |
| P4 Security and verification | T4.1-T4.5 | Validation, secret handling, bounds, accessibility, static checks. |
