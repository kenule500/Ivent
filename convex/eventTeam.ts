import { v } from "convex/values";
import {
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server";
import { secureMutation, secureQuery, getAuthenticatedUser, maskEmail } from "./helpers";
import {
  requireEventCapability,
  requireOwner,
  roleCan,
} from "./eventAccess";
import { logAdminAction } from "./audit";
import { rateLimiter } from "./rateLimiter";
import { Doc, Id } from "./_generated/dataModel";

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_TEAM_MEMBERS = 20;
export const MAX_PENDING_INVITES = 20;
const MAX_ACTIVITY_ROWS = 50;

const assignableRole = v.union(
  v.literal("co_organizer"),
  v.literal("check_in")
);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_HASH_PATTERN = /^[a-f0-9]{64}$/;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function assertEmail(email: string): string {
  const normalized = normalizeEmail(email);
  if (normalized.length > 254 || !EMAIL_PATTERN.test(normalized)) {
    throw new Error("Enter a valid email address.");
  }
  return normalized;
}

function assertTokenHash(tokenHash: string): string {
  if (!TOKEN_HASH_PATTERN.test(tokenHash)) {
    throw new Error("Invalid invitation link.");
  }
  return tokenHash;
}

async function findMemberByEmail(
  ctx: { db: import("./_generated/server").MutationCtx["db"] },
  eventId: Id<"events">,
  email: string
) {
  const members = await ctx.db
    .query("eventMembers")
    .withIndex("by_event", (q) => q.eq("eventId", eventId))
    .take(MAX_TEAM_MEMBERS + 1);

  for (const member of members) {
    const user = await ctx.db.get(member.userId);
    if (user && normalizeEmail(user.email) === email) return member;
  }
  return null;
}

async function requireTeamOwner(
  ctx: import("./_generated/server").MutationCtx,
  eventId: Id<"events">,
  user: Doc<"users">
) {
  const access = await requireEventCapability(
    ctx,
    eventId,
    user,
    "manage_team"
  );
  requireOwner(access);
  return access;
}

function assertInviteRateLimit(
  result: { ok: boolean; retryAfter?: number }
) {
  if (!result.ok) {
    throw new Error("Too many invitation attempts. Try again later.");
  }
}

/** Team roster and pending invitations (owner and co-organizer only). */
export const getTeam = secureQuery({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const { event, role } = await requireEventCapability(
      ctx,
      args.eventId,
      ctx.user,
      "view_team"
    );

    const [owner, members, invites] = await Promise.all([
      ctx.db.get(event.organizerId),
      ctx.db
        .query("eventMembers")
        .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
        .take(MAX_TEAM_MEMBERS),
      ctx.db
        .query("eventInvites")
        .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
        .take(MAX_PENDING_INVITES * 2),
    ]);

    const memberRows = await Promise.all(
      members.map(async (member) => {
        const user = await ctx.db.get(member.userId);
        return {
          _id: member._id,
          userId: member.userId,
          name: user?.name ?? "Unknown member",
          email: user?.email ?? "",
          image: user?.image,
          role: member.role,
          joinedAt: member.createdAt,
        };
      })
    );

    return {
      viewerRole: role,
      canManage: roleCan(role, "manage_team"),
      owner: {
        name: owner?.name ?? event.organizerName,
        email: owner?.email ?? "",
        image: owner?.image,
      },
      members: memberRows,
      invites: invites
        .filter((invite) => invite.status === "pending")
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, MAX_PENDING_INVITES)
        .map((invite) => ({
          _id: invite._id,
          email: invite.email,
          role: invite.role,
          expiresAt: invite.expiresAt,
          createdAt: invite.createdAt,
          lastSentAt: invite.lastSentAt,
        })),
    };
  },
});

/** Recent team events for the activity view (owner and co-organizer only). */
export const getActivity = secureQuery({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const { event } = await requireEventCapability(
      ctx,
      args.eventId,
      ctx.user,
      "view_team"
    );

    const rows = await ctx.db
      .query("auditLogs")
      .withIndex("by_target", (q) =>
        q.eq("targetType", "event").eq("targetId", event._id)
      )
      .order("desc")
      .take(MAX_ACTIVITY_ROWS);

    return rows
      .filter((row) => row.action.startsWith("event_team."))
      .map((row) => {
        const metadata = (row.metadata ?? {}) as {
          email?: unknown;
          role?: unknown;
        };
        return {
          _id: row._id,
          action: row.action,
          actorName: row.actorName,
          createdAt: row.createdAt,
          email: typeof metadata.email === "string" ? metadata.email : undefined,
          role: typeof metadata.role === "string" ? metadata.role : undefined,
        };
      });
  },
});

/** Change a member's role. Owner only; the owner is never a member row. */
export const updateMemberRole = secureMutation({
  args: { memberId: v.id("eventMembers"), role: assignableRole },
  handler: async (ctx, args) => {
    const member = await ctx.db.get(args.memberId);
    if (!member) throw new Error("Team member not found.");

    const access = await requireTeamOwner(ctx, member.eventId, ctx.user);
    if (member.role === args.role) return { success: true };

    await ctx.db.patch(member._id, {
      role: args.role,
      updatedAt: Date.now(),
    });

    const memberUser = await ctx.db.get(member.userId);
    await logAdminAction(
      ctx,
      ctx.user,
      "event_team.member_role_changed",
      "event",
      access.event._id,
      access.event.title,
      {
        email: memberUser?.email,
        role: args.role,
        previousRole: member.role,
      }
    );

    return { success: true };
  },
});

/** Remove a member. Owner only. */
export const removeMember = secureMutation({
  args: { memberId: v.id("eventMembers") },
  handler: async (ctx, args) => {
    const member = await ctx.db.get(args.memberId);
    if (!member) throw new Error("Team member not found.");

    const access = await requireTeamOwner(ctx, member.eventId, ctx.user);
    const memberUser = await ctx.db.get(member.userId);
    await ctx.db.delete(member._id);

    await logAdminAction(
      ctx,
      ctx.user,
      "event_team.member_removed",
      "event",
      access.event._id,
      access.event.title,
      { email: memberUser?.email, role: member.role }
    );

    return { success: true };
  },
});

/** Revoke a pending invitation. Owner only. */
export const revokeInvite = secureMutation({
  args: { inviteId: v.id("eventInvites") },
  handler: async (ctx, args) => {
    const invite = await ctx.db.get(args.inviteId);
    if (!invite) throw new Error("Invitation not found.");

    const access = await requireTeamOwner(ctx, invite.eventId, ctx.user);
    if (invite.status !== "pending") {
      throw new Error("This invitation is no longer pending.");
    }

    await ctx.db.patch(invite._id, {
      status: "revoked",
      revokedAt: Date.now(),
      updatedAt: Date.now(),
    });

    await logAdminAction(
      ctx,
      ctx.user,
      "event_team.invite_revoked",
      "event",
      access.event._id,
      access.event.title,
      { email: invite.email, role: invite.role }
    );

    return { success: true };
  },
});

/**
 * Create an invitation. Called only by the Node action that has already
 * generated the single-use token; only the hash crosses this boundary.
 */
export const createInviteInternal = internalMutation({
  args: {
    eventId: v.id("events"),
    email: v.string(),
    role: assignableRole,
    tokenHash: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const access = await requireTeamOwner(ctx, args.eventId, user);
    const tokenHash = assertTokenHash(args.tokenHash);
    const email = assertEmail(args.email);

    const owner = await ctx.db.get(access.event.organizerId);
    if (owner && normalizeEmail(owner.email) === email) {
      throw new Error("The event owner is already on the team.");
    }

    const limit = await rateLimiter.limit(ctx, "teamInviteCreate", {
      key: user._id,
    });
    assertInviteRateLimit(limit);

    if (await findMemberByEmail(ctx, args.eventId, email)) {
      throw new Error("This person is already on the team.");
    }

    const pending = await ctx.db
      .query("eventInvites")
      .withIndex("by_event_email", (q) =>
        q.eq("eventId", args.eventId).eq("email", email)
      )
      .take(MAX_PENDING_INVITES + 1);

    if (pending.some((invite) => invite.status === "pending")) {
      throw new Error("An invitation is already pending for this email.");
    }

    const teamSize = await ctx.db
      .query("eventMembers")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .take(MAX_TEAM_MEMBERS + 1);
    if (teamSize.length >= MAX_TEAM_MEMBERS) {
      throw new Error("This event's team is full.");
    }

    const now = Date.now();
    const inviteId = await ctx.db.insert("eventInvites", {
      eventId: args.eventId,
      email,
      role: args.role,
      tokenHash,
      status: "pending",
      invitedBy: user._id,
      expiresAt: now + INVITE_TTL_MS,
      lastSentAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await logAdminAction(
      ctx,
      user,
      "event_team.invite_created",
      "event",
      access.event._id,
      access.event.title,
      { email, role: args.role }
    );

    return {
      inviteId,
      eventTitle: access.event.title,
      eventSlug: access.event.slug,
      inviterName: user.name,
      email,
      role: args.role,
    };
  },
});

/** Rotate the token and expiry for a pending invite. Owner only. */
export const resendInviteInternal = internalMutation({
  args: { inviteId: v.id("eventInvites"), tokenHash: v.string() },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const invite = await ctx.db.get(args.inviteId);
    if (!invite) throw new Error("Invitation not found.");

    const access = await requireTeamOwner(ctx, invite.eventId, user);
    const tokenHash = assertTokenHash(args.tokenHash);

    const limit = await rateLimiter.limit(ctx, "teamInviteCreate", {
      key: user._id,
    });
    assertInviteRateLimit(limit);

    if (invite.status !== "pending") {
      throw new Error("This invitation is no longer pending.");
    }

    const now = Date.now();
    await ctx.db.patch(invite._id, {
      tokenHash,
      expiresAt: now + INVITE_TTL_MS,
      lastSentAt: now,
      updatedAt: now,
    });

    await logAdminAction(
      ctx,
      user,
      "event_team.invite_resent",
      "event",
      access.event._id,
      access.event.title,
      { email: invite.email, role: invite.role }
    );

    return {
      inviteId: invite._id,
      eventTitle: access.event.title,
      eventSlug: access.event.slug,
      inviterName: user.name,
      email: invite.email,
      role: invite.role,
    };
  },
});

/** Unauthenticated preview. Never returns the full email address. */
export const previewInviteInternal = internalQuery({
  args: { tokenHash: v.string() },
  handler: async (ctx, args) => {
    if (!TOKEN_HASH_PATTERN.test(args.tokenHash)) return null;

    const invite = await ctx.db
      .query("eventInvites")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", args.tokenHash))
      .unique();
    if (!invite) return null;

    const event = await ctx.db.get(invite.eventId);
    if (!event) return null;

    return {
      eventTitle: event.title,
      eventSlug: event.slug,
      eventDate: event.startDate,
      role: invite.role,
      emailMasked: maskEmail(invite.email),
      status: invite.status,
      expiresAt: invite.expiresAt,
      expired: invite.expiresAt < Date.now(),
    };
  },
});

/** Accept an invite as the signed-in user whose email matches the invite. */
export const acceptInviteInternal = internalMutation({
  args: { tokenHash: v.string() },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const tokenHash = assertTokenHash(args.tokenHash);

    const limit = await rateLimiter.limit(ctx, "teamInviteAccept", {
      key: user._id,
    });
    assertInviteRateLimit(limit);

    const invite = await ctx.db
      .query("eventInvites")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
      .unique();
    if (!invite) throw new Error("This invitation is invalid or has expired.");

    const event = await ctx.db.get(invite.eventId);
    if (!event) throw new Error("This invitation is invalid or has expired.");

    if (invite.status !== "pending") {
      throw new Error("This invitation is no longer available.");
    }
    if (invite.expiresAt < Date.now()) {
      throw new Error("This invitation has expired.");
    }

    // Email mismatch must not consume the token: the intended recipient can
    // still accept later after signing in with the right account.
    if (normalizeEmail(user.email) !== normalizeEmail(invite.email)) {
      throw new Error(
        "Sign in with the email address this invitation was sent to."
      );
    }

    const existing = await ctx.db
      .query("eventMembers")
      .withIndex("by_event_user", (q) =>
        q.eq("eventId", invite.eventId).eq("userId", user._id)
      )
      .unique();

    const now = Date.now();
    if (existing) {
      await ctx.db.patch(invite._id, {
        status: "accepted",
        acceptedAt: now,
        acceptedBy: user._id,
        updatedAt: now,
      });
      return {
        eventId: event._id,
        eventSlug: event.slug,
        eventTitle: event.title,
        role: existing.role,
        alreadyMember: true,
      };
    }

    const teamSize = await ctx.db
      .query("eventMembers")
      .withIndex("by_event", (q) => q.eq("eventId", invite.eventId))
      .take(MAX_TEAM_MEMBERS + 1);
    if (teamSize.length >= MAX_TEAM_MEMBERS) {
      throw new Error("This event's team is full.");
    }

    await ctx.db.insert("eventMembers", {
      eventId: invite.eventId,
      userId: user._id,
      role: invite.role,
      invitedBy: invite.invitedBy,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(invite._id, {
      status: "accepted",
      acceptedAt: now,
      acceptedBy: user._id,
      updatedAt: now,
    });

    await logAdminAction(
      ctx,
      user,
      "event_team.invite_accepted",
      "event",
      event._id,
      event.title,
      { email: invite.email, role: invite.role }
    );

    return {
      eventId: event._id,
      eventSlug: event.slug,
      eventTitle: event.title,
      role: invite.role,
      alreadyMember: false,
    };
  },
});

/** Decline an invite as its intended, signed-in recipient. */
export const declineInviteInternal = internalMutation({
  args: { tokenHash: v.string() },
  handler: async (ctx, args) => {
    const user = await getAuthenticatedUser(ctx);
    const tokenHash = assertTokenHash(args.tokenHash);

    const limit = await rateLimiter.limit(ctx, "teamInviteAccept", {
      key: user._id,
    });
    assertInviteRateLimit(limit);

    const invite = await ctx.db
      .query("eventInvites")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", tokenHash))
      .unique();
    if (!invite) throw new Error("This invitation is invalid or has expired.");

    if (invite.status !== "pending") {
      throw new Error("This invitation is no longer available.");
    }
    if (invite.expiresAt < Date.now()) {
      throw new Error("This invitation has expired.");
    }
    if (normalizeEmail(user.email) !== normalizeEmail(invite.email)) {
      throw new Error(
        "Sign in with the email address this invitation was sent to."
      );
    }

    const event = await ctx.db.get(invite.eventId);
    if (!event) throw new Error("This invitation is invalid or has expired.");

    const now = Date.now();
    await ctx.db.patch(invite._id, {
      status: "declined",
      updatedAt: now,
    });

    await logAdminAction(
      ctx,
      user,
      "event_team.invite_declined",
      "event",
      event._id,
      event.title,
      { email: invite.email, role: invite.role }
    );

    return { success: true };
  },
});

export const getInviteForSignedInUser = query({
  args: { tokenHash: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    if (!TOKEN_HASH_PATTERN.test(args.tokenHash)) return null;

    const invite = await ctx.db
      .query("eventInvites")
      .withIndex("by_tokenHash", (q) => q.eq("tokenHash", args.tokenHash))
      .unique();
    if (!invite) return null;

    const user = await getAuthenticatedUser(ctx);
    return {
      emailMatches: normalizeEmail(user.email) === normalizeEmail(invite.email),
      status: invite.status,
      expiresAt: invite.expiresAt,
    };
  },
});
