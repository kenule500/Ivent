# Review — team-roles-and-co-organizers v1

Status: PASS

- Feature: `team-roles-and-co-organizers` (BP-010)
- Version: v1
- Commit: 5d57eb8 (acceptance tests and review records), building on ee7b908 (implementation)
- Branch: `feature/team-roles-and-co-organizers` → `main`
- Reviewer: Developer
- Coverage: 15/15 acceptance criteria, 15 feature tests (TEST-001 … TEST-015) green inside a 324-test repository suite

## Verdict

An event now has a team beside its owner. `events.organizerId` remains the only source of ownership;
a member is a row in `eventMembers` with role `co_organizer` or `check_in`, and every event-scoped
organizer function resolves through `convex/eventAccess.ts` before it reads or writes anything. The
owner is the manager: they invite by email, see the pending role and expiry, resend or revoke a link,
change a member's role, and remove a member. Co-organizers run the event day to day and can read the
team; check-in staff get a minimal attendee projection and can check people in and nothing else.
Invitations carry 32 random bytes of entropy, are stored only as SHA-256 hashes, expire after seven
days, are single-use, and are bound to the invited email address.

Every module the approved plan named exists and verification reports zero missing items. No migration
is needed: an event with no membership rows falls back to `organizerId`, so pre-existing events keep
every capability their owner already had (AC-010).

## Acceptance criteria

| AC | Test | Result |
| --- | --- | --- |
| AC-001 | TEST-001 | ✅ Pass |
| AC-002 | TEST-002 | ✅ Pass |
| AC-003 | TEST-003 | ✅ Pass |
| AC-004 | TEST-004 | ✅ Pass |
| AC-005 | TEST-005 | ✅ Pass |
| AC-006 | TEST-006 | ✅ Pass |
| AC-007 | TEST-007 | ✅ Pass |
| AC-008 | TEST-008 | ✅ Pass |
| AC-009 | TEST-009 | ✅ Pass |
| AC-010 | TEST-010 | ✅ Pass |
| AC-011 | TEST-011 | ✅ Pass |
| AC-012 | TEST-012 | ✅ Pass |
| AC-013 | TEST-013 | ✅ Pass |
| AC-014 | TEST-014 | ✅ Pass |
| AC-015 | TEST-015 | ✅ Pass |

## What the tests prove

- **TEST-001 / TEST-002:** an invitation created through the Node action comes back as a copyable
  `/invite/<token>` link whose stored value is exactly the SHA-256 hex of that token; the invite row
  serializes without the raw token anywhere in it.
- **TEST-003 / TEST-004:** acceptance is transactional. A matching account gets exactly one membership
  and the invite flips to `accepted`; a second attempt with the same token is refused. A mismatched
  account is told to sign in with the invited address and the invite is left `pending`, so the token
  is not burned. Unknown, expired, revoked, and already-used tokens are each refused and the public
  preview only ever shows a masked email.
- **TEST-005 / TEST-006:** role changes and removals take effect on the next request — no cached
  session, no re-login. A demoted co-organizer immediately loses revenue and attendee email; a removed
  member gets `Event not found or access denied.` from every event surface and no longer sees the event
  in `/my-events`.
- **TEST-007 / TEST-008:** check-in staff work the door with the smallest possible payload — no email,
  no user id, no revenue — and cannot cancel, export, manage the team, or delete. Co-organizers can do
  all of that except managing the team and deleting the event.
- **TEST-009:** seven organizer surfaces answer a non-member with the same single message, so an
  outsider cannot tell an event they were removed from apart from one that never existed.
- **TEST-010 / TEST-011:** legacy events keep working with no membership row, and `/my-events` shows an
  owner their own events and a member their shared ones, each with the correct role.
- **TEST-012:** every team change writes one `event_team.*` audit row targeting the event, and no audit
  row contains a token or a token hash.
- **TEST-013 / TEST-014 / TEST-015:** duplicates are refused without touching the existing invitation;
  an email provider failure returns `emailSent: false` but leaves a working link; resend rotates the
  token so the old link dies, and revoke kills the link outright.

## Findings

1. **low** — `convex/eventTeam.ts` exports `getInviteForSignedInUser`, a public query nothing imports.
   It duplicates the signed-in preview the invite page gets from `eventTeamNode.previewInvite`. Delete
   it during archive cleanup; no contract depends on it.
2. **low** — `getTeam` filters pending invites in memory after `take(MAX_PENDING_INVITES * 2)` because
   `eventInvites` has no `by_event_status` index. The read stays bounded and inside the NFR-007 ceiling,
   but an event with many revoked invites could show fewer than 20 pending ones.
3. **info** — The plan named `logEventTeamAction`; the implementation uses the existing
   `logAdminAction` with typed `event_team.*` literals. Behavior matches the plan and the admin query is
   unchanged.
4. **info** — The plan budgeted 100 members and 100 pending invites; the implementation enforces 20 of
   each, which is inside the ceiling and keeps the roster readable.

## Evidence

- `.sdrive/governance/team-roles-and-co-organizers/v1/test-evidence.json` — 15 passed, 0 failed, commit `07dabb9`
- `.sdrive/reports/tests/test-report-team-roles-and-co-organizers-v1-2026-12-02.md` — AC → test mapping
- `.sdrive/governance/team-roles-and-co-organizers/v1/verification.json` — plan/trace verification, 0 missing
- `.sdrive/reports/tests/raw/team-roles-and-co-organizers-vitest.json` — JSON reporter output for the feature run
- `.sdrive/reports/tests/raw/team-roles-and-co-organizers-full-suite-vitest.json` — full repository suite, 324/324 passed

## Not verified here

- Live Mailtrap delivery and the Convex deployment: no credentials or deployment URL exist in this
  environment. The failure path is exercised for real (missing credentials), and the success path is
  covered by the transport contract that the lifecycle-email tests already pin.
- The invite page and Team tab are reviewed from source and by the existing UI suites; no browser
  session was driven against a running deployment.
