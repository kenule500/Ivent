# Test Report: Team Roles and Co-organizers (v1)

## 1. Summary
- **Date:** 2026-12-02
- **Feature:** team-roles-and-co-organizers
- **Version:** v1
- **Total ACs:** 15
- **Tested ACs:** 15
- **Coverage:** 100%
- **Tests Passed:** 15/15 in `test/team-roles-and-co-organizers/team-access.test.ts` (0 failed, 0 skipped)
- **Repository suite:** 324/324 tests across 205 files, 0 failed
- **Evidence:** `.sdrive/governance/team-roles-and-co-organizers/v1/test-evidence.json` (exit 0, commit `07dabb9`, TEST-001…TEST-015)

## 2. AC → Test Mapping
| AC ID | Test ID | Test | Status |
|-------|---------|------|--------|
| AC-001 | TEST-001 | `owner can invite a teammate by email and see the pending role and expiry` | ✅ Pass |
| AC-002 | TEST-002 | `invite link carries a 256-bit token and only its SHA-256 hash is stored` | ✅ Pass |
| AC-003 | TEST-003 | `a matching, unexpired token creates one membership and cannot be reused` | ✅ Pass |
| AC-004 | TEST-004 | `a mismatched account cannot consume a token and invalid states are refused` | ✅ Pass |
| AC-005 | TEST-005 | `changing a role takes effect on the next query and is audited` | ✅ Pass |
| AC-006 | TEST-006 | `removing a member denies every event surface on the next request and is audited` | ✅ Pass |
| AC-007 | TEST-007 | `check-in staff get a minimal projection and check in without PII or admin powers` | ✅ Pass |
| AC-008 | TEST-008 | `a co-organizer can operate the event but cannot manage the team or delete it` | ✅ Pass |
| AC-009 | TEST-009 | `a non-member is rejected by every organizer surface with one non-enumerating error` | ✅ Pass |
| AC-010 | TEST-010 | `a legacy owner keeps every capability without a membership row` | ✅ Pass |
| AC-011 | TEST-011 | `shared events appear in my-events with the role while unrelated events stay hidden` | ✅ Pass |
| AC-012 | TEST-012 | `every team change writes a non-secret audit row readable by the owner` | ✅ Pass |
| AC-013 | TEST-013 | `an existing member or pending invite blocks a duplicate invitation` | ✅ Pass |
| AC-014 | TEST-014 | `an email failure leaves the invitation pending and the copy link working` | ✅ Pass |
| AC-015 | TEST-015 | `resend rotates the link and revoke refuses the old one` | ✅ Pass |

All tests live in `test/team-roles-and-co-organizers/team-access.test.ts` and run against a real
`convex-test` backend with seeded users, events, memberships, invites, and a registration.

## 3. What each suite proves
- **TEST-001 (invite):** `createInviteInternal` normalizes the email and persists a pending invite that
  `getTeam` returns with the role and a seven-day expiry; the owner sees `canManage: true`.
- **TEST-002 (link and hash):** `eventTeamNode.createInvite` returns a `/invite/<token>` URL whose token
  is at least 40 base64url characters; the stored `tokenHash` equals the SHA-256 hex of that token and
  the serialized row never contains the token.
- **TEST-003 (accept once):** a matching account accepts a check-in token, one membership appears with
  the invited role, the invite becomes `accepted`, and a repeat accept is refused.
- **TEST-004 (invalid tokens):** a mismatched account is told to sign in with the invited address and
  the invite stays `pending`; unknown, expired, revoked, and used tokens are each refused with no
  membership written; the public preview masks the email.
- **TEST-005 (role change):** the demoted member's next dashboard reports `check_in`, revenue is gone,
  attendee rows lose the email, and the activity feed records `event_team.member_role_changed`.
- **TEST-006 (removal):** dashboard, team, and registrations all throw `Event not found or access
  denied.` afterwards, `/my-events` no longer lists the event, and `event_team.member_removed` is logged.
- **TEST-007 (check-in staff):** dashboard, list, and check-in work; revenue is 0, every permission flag
  is false, rows carry no `attendeeEmail` or `userId`, and cancel, delete, and team reads are denied.
- **TEST-008 (co-organizer):** full dashboard, attendee email, cancellation, and check-in succeed; team
  management and deletion are refused and `canManageTeam`/`canDeleteEvent` are false.
- **TEST-009 (non-member):** dashboard, registrations, team, check-in, cancel, role change, and delete
  all answer `Event not found or access denied.`
- **TEST-010 (legacy owner):** an event with no membership row for its owner reports `viewerRole:
  owner` with all six permissions and can be deleted.
- **TEST-011 (my-events):** owner sees the event as `owner`, the member as `co_organizer`, and an
  unrelated owner's event appears for neither.
- **TEST-012 (audit):** create, resend, revoke, role change, and removal each write an `event_team.*`
  row targeting the event, attributed to the owner, with no token or hash anywhere in the log.
- **TEST-013 (duplicates):** an existing member and a pending email are both refused; exactly one invite
  row survives and it still holds the first token.
- **TEST-014 (email failure):** with Mailtrap credentials unset the action returns `emailSent: false`,
  the invite stays pending, and its preview resolves.
- **TEST-015 (resend and revoke):** resend invalidates the old token and the new one is accepted; a
  revoked invite is refused.

## 4. Supporting checks
- `npx tsc --noEmit` — exit 0
- `npx eslint test/team-roles-and-co-organizers/team-access.test.ts` — exit 0
- `npx sdrive verify team-roles-and-co-organizers` — 70 matched, 0 missing, status WARN (40 files outside the plan's scope list)

## 5. Not verified in this environment
- Live Mailtrap delivery: no credentials exist locally. The failure path is exercised for real and the
  success path is covered by the transport contract the lifecycle-email suites already pin.
- No browser session was driven against a Convex deployment; the invite page and Team tab are covered by
  the existing UI suites and source review.
