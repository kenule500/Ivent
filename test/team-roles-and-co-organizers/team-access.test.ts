import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { createConvexTest, identityFor } from "../helpers/convex";
import { seedEvent, seedRegistration, seedUser } from "../helpers/seed";

const ownerIdentity = identityFor("token|owner", "Owner", "owner@example.com");
const coIdentity = identityFor("token|co", "Co Organizer", "co@example.com");
const staffIdentity = identityFor("token|staff", "Door Staff", "staff@example.com");
const inviteeIdentity = identityFor("token|invitee", "Invitee", "invitee@example.com");
const outsiderIdentity = identityFor("token|outsider", "Outsider", "outsider@example.com");

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

async function setup() {
  const t = createConvexTest();

  const ids = await t.run(async (ctx) => {
    const ownerId = await seedUser(ctx, {
      name: ownerIdentity.name,
      tokenIdentifier: ownerIdentity.tokenIdentifier,
      email: ownerIdentity.email,
      freeEventsCreated: 1,
    });
    const coId = await seedUser(ctx, {
      name: coIdentity.name,
      tokenIdentifier: coIdentity.tokenIdentifier,
      email: coIdentity.email,
    });
    const staffId = await seedUser(ctx, {
      name: staffIdentity.name,
      tokenIdentifier: staffIdentity.tokenIdentifier,
      email: staffIdentity.email,
    });
    await seedUser(ctx, {
      name: inviteeIdentity.name,
      tokenIdentifier: inviteeIdentity.tokenIdentifier,
      email: inviteeIdentity.email,
    });
    const outsiderId = await seedUser(ctx, {
      name: outsiderIdentity.name,
      tokenIdentifier: outsiderIdentity.tokenIdentifier,
      email: outsiderIdentity.email,
    });

    const now = Date.now();
    const eventId = await seedEvent(ctx, ownerId, {
      title: "Team Summit",
      slug: "team-summit",
      ticketType: "paid",
      ticketPrice: 250,
      capacity: 50,
      registrationCount: 1,
    });
    const otherEventId = await seedEvent(ctx, outsiderId, {
      title: "Unrelated Event",
      slug: "unrelated-event",
    });
    const registrationId = await seedRegistration(ctx, eventId, outsiderId, {
      attendeeName: "Attendee One",
      attendeeEmail: "attendee@example.com",
      qrCode: "EVT-TEAM-0001",
    });
    const coMemberId = await ctx.db.insert("eventMembers", {
      eventId,
      userId: coId,
      role: "co_organizer",
      invitedBy: ownerId,
      createdAt: now,
      updatedAt: now,
    });
    const staffMemberId = await ctx.db.insert("eventMembers", {
      eventId,
      userId: staffId,
      role: "check_in",
      invitedBy: ownerId,
      createdAt: now,
      updatedAt: now,
    });

    return {
      ownerId,
      coId,
      staffId,
      outsiderId,
      eventId,
      otherEventId,
      registrationId,
      coMemberId,
      staffMemberId,
    };
  });

  return { t, ...ids };
}

async function createInvite(
  t: Awaited<ReturnType<typeof setup>>["t"],
  eventId: Awaited<ReturnType<typeof setup>>["eventId"],
  email: string,
  role: "co_organizer" | "check_in",
  token: string
) {
  return await t.withIdentity(ownerIdentity).mutation(
    internal.eventTeam.createInviteInternal,
    { eventId, email, role, tokenHash: hash(token) }
  );
}

describe("Team roles and co-organizers", () => {
  test("AC-001 TEST-001: the owner can invite a teammate by email and see the pending role and expiry", async () => {
    const { t, eventId } = await setup();

    const invite = await createInvite(t, eventId, "newco@example.com", "co_organizer", "invite-one");
    const team = await t.withIdentity(ownerIdentity).query(api.eventTeam.getTeam, { eventId });

    expect(team.canManage).toBe(true);
    expect(team.invites).toHaveLength(1);
    expect(team.invites[0]).toMatchObject({
      _id: invite.inviteId,
      email: "newco@example.com",
      role: "co_organizer",
    });
    expect(team.invites[0].expiresAt).toBeGreaterThan(Date.now() + 6 * 24 * 60 * 60 * 1000);
  });

  test("AC-002 TEST-002: the invite link carries a 256-bit token and only its SHA-256 hash is stored", async () => {
    const { t, eventId } = await setup();

    const result = await t.withIdentity(ownerIdentity).action(api.eventTeamNode.createInvite, {
      eventId,
      email: "linked@example.com",
      role: "check_in",
    });
    const token = result.url.split("/invite/")[1];
    const stored = await t.run(async (ctx) => await ctx.db.get(result.inviteId));

    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(stored?.tokenHash).toBe(hash(token));
    expect(stored?.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(stored)).not.toContain(token);
  });

  test("AC-014 TEST-014: an email failure leaves the invitation pending and the copy link working", async () => {
    const { t, eventId } = await setup();
    const savedUser = process.env.MAILTRAP_SMTP_USER;
    const savedPass = process.env.MAILTRAP_SMTP_PASS;
    const savedFrom = process.env.MAILTRAP_FROM_EMAIL;
    process.env.MAILTRAP_SMTP_USER = "";
    process.env.MAILTRAP_SMTP_PASS = "";
    process.env.MAILTRAP_FROM_EMAIL = "";

    try {
      const result = await t.withIdentity(ownerIdentity).action(api.eventTeamNode.createInvite, {
        eventId,
        email: "offline@example.com",
        role: "co_organizer",
      });
      const token = result.url.split("/invite/")[1];
      const stored = await t.run(async (ctx) => await ctx.db.get(result.inviteId));
      const preview = await t.action(api.eventTeamNode.previewInvite, { token });

      expect(result.emailSent).toBe(false);
      expect(stored?.status).toBe("pending");
      expect(preview?.status).toBe("pending");
      expect(preview?.emailMasked).not.toBe("offline@example.com");
    } finally {
      if (savedUser === undefined) delete process.env.MAILTRAP_SMTP_USER;
      else process.env.MAILTRAP_SMTP_USER = savedUser;
      if (savedPass === undefined) delete process.env.MAILTRAP_SMTP_PASS;
      else process.env.MAILTRAP_SMTP_PASS = savedPass;
      if (savedFrom === undefined) delete process.env.MAILTRAP_FROM_EMAIL;
      else process.env.MAILTRAP_FROM_EMAIL = savedFrom;
    }
  });

  test("AC-003 TEST-003: a matching, unexpired token creates one membership and cannot be reused", async () => {
    const { t, eventId, coId, coMemberId } = await setup();
    const token = "accept-once-token";
    const invite = await createInvite(t, eventId, inviteeIdentity.email, "check_in", token);

    const accepted = await t.withIdentity(inviteeIdentity).mutation(
      internal.eventTeam.acceptInviteInternal,
      { tokenHash: hash(token) }
    );
    const member = await t.run(async (ctx) => await ctx.db.get(invite.inviteId));
    const memberships = await t.run(async (ctx) =>
      await ctx.db.query("eventMembers").withIndex("by_event", (q) => q.eq("eventId", eventId)).collect()
    );

    expect(accepted.eventId).toBe(eventId);
    expect(accepted.role).toBe("check_in");
    expect(member?.status).toBe("accepted");
    expect(accepted.alreadyMember).toBe(false);
    expect(memberships).toHaveLength(3);
    expect(memberships.some((row) => row.userId === coId && row._id === coMemberId)).toBe(true);

    await expect(
      t.withIdentity(inviteeIdentity).mutation(internal.eventTeam.acceptInviteInternal, { tokenHash: hash(token) })
    ).rejects.toThrow("This invitation is no longer available.");
  });

  test("AC-004 TEST-004: a mismatched account cannot consume a token and invalid states are refused", async () => {
    const { t, eventId, ownerId } = await setup();
    const token = "mismatch-does-not-consume";
    const invite = await createInvite(t, eventId, inviteeIdentity.email, "co_organizer", token);

    await expect(
      t.withIdentity(coIdentity).mutation(internal.eventTeam.acceptInviteInternal, { tokenHash: hash(token) })
    ).rejects.toThrow("Sign in with the email address this invitation was sent to.");

    const stillPending = await t.run(async (ctx) => await ctx.db.get(invite.inviteId));
    expect(stillPending?.status).toBe("pending");

    await t.withIdentity(inviteeIdentity).mutation(internal.eventTeam.acceptInviteInternal, { tokenHash: hash(token) });

    await expect(
      t.withIdentity(inviteeIdentity).mutation(internal.eventTeam.acceptInviteInternal, { tokenHash: hash("unknown-token") })
    ).rejects.toThrow("This invitation is invalid or has expired.");

    const now = Date.now();
    const expired = await t.run(async (ctx) =>
      await ctx.db.insert("eventInvites", {
        eventId,
        email: "expired@example.com",
        role: "check_in",
        tokenHash: hash("expired-token"),
        status: "pending",
        invitedBy: ownerId,
        expiresAt: now - 1000,
        createdAt: now - 2000,
        updatedAt: now - 2000,
      })
    );
    await expect(
      t.withIdentity(inviteeIdentity).mutation(internal.eventTeam.acceptInviteInternal, { tokenHash: hash("expired-token") })
    ).rejects.toThrow(/expired/i);

    const revoked = await createInvite(t, eventId, "revoked@example.com", "co_organizer", "revoked-token");
    await t.withIdentity(ownerIdentity).mutation(api.eventTeam.revokeInvite, { inviteId: revoked.inviteId });
    await expect(
      t.withIdentity(inviteeIdentity).mutation(internal.eventTeam.acceptInviteInternal, { tokenHash: hash("revoked-token") })
    ).rejects.toThrow("This invitation is no longer available.");

    const preview = await t.query(internal.eventTeam.previewInviteInternal, { tokenHash: hash(token) });
    expect(preview?.emailMasked).not.toBe(inviteeIdentity.email);
    expect(expired).toBeTruthy();
  });

  test("AC-005 TEST-005: changing a role takes effect on the next query and is audited", async () => {
    const { t, eventId, coMemberId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventTeam.updateMemberRole, {
      memberId: coMemberId,
      role: "check_in",
    });

    const dashboard = await t.withIdentity(coIdentity).query(api.dashboard.getEventDashboard, { eventId });
    const registrations = await t.withIdentity(coIdentity).query(api.registrations.getEventRegistrations, { eventId });
    const activity = await t.withIdentity(ownerIdentity).query(api.eventTeam.getActivity, { eventId });

    expect(dashboard.viewerRole).toBe("check_in");
    expect(dashboard.permissions.canViewRevenue).toBe(false);
    expect("attendeeEmail" in registrations[0]).toBe(false);
    expect(activity.map((row) => row.action)).toContain("event_team.member_role_changed");
    expect(activity.find((row) => row.action === "event_team.member_role_changed")).toMatchObject({
      email: coIdentity.email,
      role: "check_in",
    });
  });

  test("AC-006 TEST-006: removing a member denies every event surface on the next request and is audited", async () => {
    const { t, eventId, coMemberId } = await setup();

    await t.withIdentity(ownerIdentity).mutation(api.eventTeam.removeMember, { memberId: coMemberId });

    await expect(t.withIdentity(coIdentity).query(api.dashboard.getEventDashboard, { eventId })).rejects.toThrow(
      "Event not found or access denied."
    );
    await expect(t.withIdentity(coIdentity).query(api.eventTeam.getTeam, { eventId })).rejects.toThrow(
      "Event not found or access denied."
    );
    await expect(t.withIdentity(coIdentity).query(api.registrations.getEventRegistrations, { eventId })).rejects.toThrow(
      "Event not found or access denied."
    );

    const mine = await t.withIdentity(coIdentity).query(api.events.getMyEvents, {});
    const activity = await t.withIdentity(ownerIdentity).query(api.eventTeam.getActivity, { eventId });

    expect(mine).toHaveLength(0);
    expect(activity.map((row) => row.action)).toContain("event_team.member_removed");
  });

  test("AC-007 TEST-007: check-in staff get a minimal projection and check in without PII or admin powers", async () => {
    const { t, eventId, registrationId } = await setup();

    const dashboard = await t.withIdentity(staffIdentity).query(api.dashboard.getEventDashboard, { eventId });
    const registrations = await t.withIdentity(staffIdentity).query(api.registrations.getEventRegistrations, { eventId });
    const checkedIn = await t.withIdentity(staffIdentity).mutation(api.registrations.checkInAttendee, {
      qrCode: "EVT-TEAM-0001",
    });

    expect(dashboard.viewerRole).toBe("check_in");
    expect(dashboard.stats.totalRevenue).toBe(0);
    expect(dashboard.permissions).toMatchObject({
      canViewRevenue: false,
      canViewAttendees: false,
      canViewTeam: false,
      canManageTeam: false,
      canDeleteEvent: false,
      canExport: false,
    });
    expect(registrations[0]).not.toHaveProperty("attendeeEmail");
    expect(registrations[0]).not.toHaveProperty("userId");
    expect(checkedIn.success).toBe(true);
    expect(checkedIn.registration).not.toHaveProperty("attendeeEmail");

    await expect(
      t.withIdentity(staffIdentity).mutation(api.registrations.cancelRegistration, { registrationId })
    ).rejects.toThrow(/not authorized|access denied/i);
    await expect(t.withIdentity(staffIdentity).mutation(api.events.deleteEvent, { eventId })).rejects.toThrow(
      "Event not found or access denied."
    );
    await expect(t.withIdentity(staffIdentity).query(api.eventTeam.getTeam, { eventId })).rejects.toThrow(
      "Event not found or access denied."
    );
  });

  test("AC-008 TEST-008: a co-organizer can operate the event but cannot manage the team or delete it", async () => {
    const { t, eventId, registrationId, coMemberId } = await setup();

    const dashboard = await t.withIdentity(coIdentity).query(api.dashboard.getEventDashboard, { eventId });
    const registrations = await t.withIdentity(coIdentity).query(api.registrations.getEventRegistrations, { eventId });
    const cancelled = await t.withIdentity(coIdentity).mutation(api.registrations.cancelRegistration, { registrationId });

    expect(dashboard.viewerRole).toBe("co_organizer");
    expect(dashboard.permissions).toMatchObject({
      canViewRevenue: true,
      canViewAttendees: true,
      canViewTeam: true,
      canManageTeam: false,
      canDeleteEvent: false,
      canExport: true,
    });
    expect(registrations[0]).toHaveProperty("attendeeEmail", "attendee@example.com");
    expect(cancelled).toMatchObject({ success: true });

    await expect(
      t.withIdentity(coIdentity).mutation(api.eventTeam.updateMemberRole, { memberId: coMemberId, role: "check_in" })
    ).rejects.toThrow("Event not found or access denied.");
    await expect(t.withIdentity(coIdentity).mutation(api.events.deleteEvent, { eventId })).rejects.toThrow(
      "Event not found or access denied."
    );
  });

  test("AC-009 TEST-009: a non-member is rejected by every organizer surface with one non-enumerating error", async () => {
    const { t, eventId, coMemberId, registrationId } = await setup();
    const denied = "Event not found or access denied.";

    await expect(t.withIdentity(outsiderIdentity).query(api.dashboard.getEventDashboard, { eventId })).rejects.toThrow(denied);
    await expect(t.withIdentity(outsiderIdentity).query(api.registrations.getEventRegistrations, { eventId })).rejects.toThrow(denied);
    await expect(t.withIdentity(outsiderIdentity).query(api.eventTeam.getTeam, { eventId })).rejects.toThrow(denied);
    await expect(
      t.withIdentity(outsiderIdentity).mutation(api.registrations.checkInAttendee, { qrCode: "EVT-TEAM-0001" })
    ).rejects.toThrow(denied);
    await expect(
      t.withIdentity(staffIdentity).mutation(api.registrations.cancelRegistration, { registrationId })
    ).rejects.toThrow(denied);
    await expect(
      t.withIdentity(outsiderIdentity).mutation(api.eventTeam.updateMemberRole, { memberId: coMemberId, role: "check_in" })
    ).rejects.toThrow(denied);
    await expect(t.withIdentity(outsiderIdentity).mutation(api.events.deleteEvent, { eventId })).rejects.toThrow(denied);
  });

  test("AC-010 TEST-010: a legacy owner keeps every capability without a membership row", async () => {
    const { t, eventId, ownerId } = await setup();
    const memberRow = await t.run(async (ctx) =>
      await ctx.db.query("eventMembers").withIndex("by_event_user", (q) => q.eq("eventId", eventId).eq("userId", ownerId)).unique()
    );
    const dashboard = await t.withIdentity(ownerIdentity).query(api.dashboard.getEventDashboard, { eventId });

    expect(memberRow).toBeNull();
    expect(dashboard.viewerRole).toBe("owner");
    expect(dashboard.permissions).toEqual({
      canViewRevenue: true,
      canViewAttendees: true,
      canViewTeam: true,
      canManageTeam: true,
      canDeleteEvent: true,
      canExport: true,
 canEditEvent: true,
 canCancelEvent: true,
    });

    await t.withIdentity(ownerIdentity).mutation(api.events.deleteEvent, { eventId });
    const deleted = await t.run(async (ctx) => await ctx.db.get(eventId));
    expect(deleted).toBeNull();
  });

  test("AC-011 TEST-011: shared events appear in my-events with the role while unrelated events stay hidden", async () => {
    const { t, eventId, otherEventId } = await setup();

    const ownerEvents = await t.withIdentity(ownerIdentity).query(api.events.getMyEvents, {});
    const coEvents = await t.withIdentity(coIdentity).query(api.events.getMyEvents, {});
    const outsiderEvents = await t.withIdentity(outsiderIdentity).query(api.events.getMyEvents, {});

    expect(ownerEvents.map((event) => [event._id, event.viewerRole])).toEqual([[eventId, "owner"]]);
    expect(coEvents.map((event) => [event._id, event.viewerRole])).toEqual([[eventId, "co_organizer"]]);
    expect(coEvents.some((event) => event._id === otherEventId)).toBe(false);
    expect(outsiderEvents.map((event) => event._id)).toContain(otherEventId);
    expect(outsiderEvents.map((event) => event._id)).not.toContain(eventId);
  });

  test("AC-012 TEST-012: every team change writes a non-secret audit row readable by the owner", async () => {
    const { t, eventId, coMemberId, staffMemberId } = await setup();
    const created = await createInvite(t, eventId, "audit@example.com", "co_organizer", "audit-create");

    await t.withIdentity(ownerIdentity).mutation(internal.eventTeam.resendInviteInternal, {
      inviteId: created.inviteId,
      tokenHash: hash("audit-resend"),
    });
    await t.withIdentity(ownerIdentity).mutation(api.eventTeam.revokeInvite, { inviteId: created.inviteId });
    await t.withIdentity(ownerIdentity).mutation(api.eventTeam.updateMemberRole, { memberId: coMemberId, role: "check_in" });
    await t.withIdentity(ownerIdentity).mutation(api.eventTeam.removeMember, { memberId: staffMemberId });

    const activity = await t.withIdentity(ownerIdentity).query(api.eventTeam.getActivity, { eventId });
    const actions = activity.map((row) => row.action);
    const auditRows = await t.run(async (ctx) => await ctx.db.query("auditLogs").collect());

    expect(actions).toEqual(expect.arrayContaining([
      "event_team.invite_created",
      "event_team.invite_resent",
      "event_team.invite_revoked",
      "event_team.member_role_changed",
      "event_team.member_removed",
    ]));
    expect(activity.every((row) => row.actorName === "Owner")).toBe(true);
    expect(JSON.stringify(auditRows)).not.toContain(hash("audit-create"));
    expect(auditRows.every((row) => row.targetType === "event" && row.targetId === eventId)).toBe(true);
  });

  test("AC-013 TEST-013: an existing member or pending invite blocks a duplicate invitation", async () => {
    const { t, eventId } = await setup();

    await expect(createInvite(t, eventId, coIdentity.email, "check_in", "duplicate-member")).rejects.toThrow(
      /already on the team/i
    );
    await createInvite(t, eventId, "pending@example.com", "co_organizer", "first-pending");
    await expect(createInvite(t, eventId, "pending@example.com", "check_in", "second-pending")).rejects.toThrow(
      /already pending/i
    );

    const invites = await t.run(async (ctx) =>
      await ctx.db.query("eventInvites").withIndex("by_event", (q) => q.eq("eventId", eventId)).collect()
    );
    expect(invites).toHaveLength(1);
    expect(invites[0].tokenHash).toBe(hash("first-pending"));
  });

  test("AC-015 TEST-015: resend rotates the link and revoke refuses the old one", async () => {
    const { t, eventId } = await setup();
    const created = await createInvite(t, eventId, inviteeIdentity.email, "co_organizer", "old-link");

    await t.withIdentity(ownerIdentity).mutation(internal.eventTeam.resendInviteInternal, {
      inviteId: created.inviteId,
      tokenHash: hash("new-link"),
    });

    await expect(
      t.withIdentity(inviteeIdentity).mutation(internal.eventTeam.acceptInviteInternal, { tokenHash: hash("old-link") })
    ).rejects.toThrow("This invitation is invalid or has expired.");

    const accepted = await t.withIdentity(inviteeIdentity).mutation(internal.eventTeam.acceptInviteInternal, {
      tokenHash: hash("new-link"),
    });
    expect(accepted.role).toBe("co_organizer");

    const second = await createInvite(t, eventId, "revoke@example.com", "check_in", "revoke-link");
    await t.withIdentity(ownerIdentity).mutation(api.eventTeam.revokeInvite, { inviteId: second.inviteId });
    await expect(
      t.withIdentity(inviteeIdentity).mutation(internal.eventTeam.acceptInviteInternal, { tokenHash: hash("revoke-link") })
    ).rejects.toThrow("This invitation is no longer available.");
  });
});
