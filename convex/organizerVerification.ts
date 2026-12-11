import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireAdmin, secureMutation, secureQuery } from "./helpers";
import { logAdminAction } from "./audit";
import {
  validateDecisionReason,
  validateVerificationRequest,
} from "../lib/organizerProfile";

const requestStatus = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("rejected"),
  v.literal("withdrawn"),
);

/** Private status for the requesting organizer only. */
export const getMine = secureQuery({
  args: {},
  handler: async (ctx) => {
    const profile = await ctx.db
      .query("organizerProfiles")
      .withIndex("by_user", (q) => q.eq("userId", ctx.user._id))
      .unique();

    const request = await ctx.db
      .query("organizerVerificationRequests")
      .withIndex("by_user", (q) => q.eq("userId", ctx.user._id))
      .order("desc")
      .first();

    return {
      profileStatus: profile?.verificationStatus ?? null,
      profileId: profile?._id ?? null,
      request: request
        ? {
            legalName: request.legalName,
            businessEmail: request.businessEmail,
            businessUrl: request.businessUrl,
            evidenceNote: request.evidenceNote,
            status: request.status,
            submittedAt: request.submittedAt,
            reviewedAt: request.reviewedAt,
            decisionReason: request.decisionReason,
          }
        : null,
    };
  },
});

/** Submit one pending request at a time (FR-007, FR-012). */
export const submit = secureMutation({
  args: {
    legalName: v.string(),
    businessEmail: v.string(),
    businessUrl: v.optional(v.string()),
    evidenceNote: v.string(),
  },
  rateLimitName: "verificationSubmit",
  handler: async (ctx, args) => {
    const result = validateVerificationRequest(args);
    if (!result.ok) {
      throw new Error(Object.values(result.errors)[0] ?? "Invalid verification request.");
    }

    const profile = await ctx.db
      .query("organizerProfiles")
      .withIndex("by_user", (q) => q.eq("userId", ctx.user._id))
      .unique();
    if (!profile) throw new Error("Create your organizer profile first.");
    if (profile.verificationStatus === "verified") {
      throw new Error("This organizer is already verified.");
    }

    const pending = await ctx.db
      .query("organizerVerificationRequests")
      .withIndex("by_user_status", (q) =>
        q.eq("userId", ctx.user._id).eq("status", "pending"),
      )
      .first();
    if (pending) {
      throw new Error("A verification request is already pending. Withdraw it before applying again.");
    }

    const now = Date.now();
    const requestId = await ctx.db.insert("organizerVerificationRequests", {
      profileId: profile._id,
      userId: ctx.user._id,
      legalName: result.value.legalName,
      businessEmail: result.value.businessEmail,
      businessUrl: result.value.businessUrl,
      evidenceNote: result.value.evidenceNote,
      status: "pending",
      submittedAt: now,
    });

    await ctx.db.patch(profile._id, {
      verificationStatus: "pending",
      verifiedAt: undefined,
      updatedAt: now,
    });

    await logAdminAction(
      ctx,
      ctx.user,
      "organizer.verification_submitted",
      "organizer",
      profile._id,
      profile.displayName,
      { requestId: String(requestId), status: "pending" },
    );

    return { requestId, status: "pending" as const };
  },
});

/** The organizer can withdraw a pending request. */
export const withdraw = secureMutation({
  args: {},
  handler: async (ctx) => {
    const pending = await ctx.db
      .query("organizerVerificationRequests")
      .withIndex("by_user_status", (q) =>
        q.eq("userId", ctx.user._id).eq("status", "pending"),
      )
      .first();
    if (!pending) throw new Error("There is no pending verification request to withdraw.");

    const profile = await ctx.db.get(pending.profileId);
    const now = Date.now();
    await ctx.db.patch(pending._id, { status: "withdrawn", reviewedAt: now });
    if (profile) {
      await ctx.db.patch(profile._id, {
        verificationStatus: "unverified",
        updatedAt: now,
      });
    }

    if (profile) {
      await logAdminAction(
        ctx,
        ctx.user,
        "organizer.verification_withdrawn",
        "organizer",
        profile._id,
        profile.displayName,
        { requestId: String(pending._id), status: "withdrawn" },
      );
    }

    return { status: "withdrawn" as const };
  },
});

/** Admin-only, bounded queue with the private evidence projection. */
export const listForAdmin = query({
  args: { status: v.optional(requestStatus) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const status = args.status ?? "pending";

    const requests = await ctx.db
      .query("organizerVerificationRequests")
      .withIndex("by_status_submitted", (q) => q.eq("status", status))
      .order("asc")
      .take(100);

    const profiles = new Map<
      string,
      {
        profileId: Id<"organizerProfiles">;
        displayName: string;
        slug: string;
        isPublished: boolean;
        verificationStatus: string;
      }
    >();

    const rows = [];
    for (const request of requests) {
      let profile = profiles.get(request.profileId);
      if (!profile) {
        const doc = await ctx.db.get(request.profileId);
        if (!doc) continue;
        profile = {
          profileId: doc._id,
          displayName: doc.displayName,
          slug: doc.slug,
          isPublished: doc.isPublished,
          verificationStatus: doc.verificationStatus,
        };
        profiles.set(request.profileId, profile);
      }

      rows.push({
        requestId: request._id,
        legalName: request.legalName,
        businessEmail: request.businessEmail,
        businessUrl: request.businessUrl,
        evidenceNote: request.evidenceNote,
        status: request.status,
        submittedAt: request.submittedAt,
        reviewedAt: request.reviewedAt,
        decisionReason: request.decisionReason,
        profile,
      });
    }

    return rows;
  },
});

/** Approve a still-pending request and make the badge eligible (FR-008, FR-009). */
export const approve = mutation({
  args: { requestId: v.id("organizerVerificationRequests") },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const request = await ctx.db.get(args.requestId);
    if (!request || request.status !== "pending") {
      throw new Error("This verification request is no longer pending.");
    }
    const profile = await ctx.db.get(request.profileId);
    if (!profile) throw new Error("The organizer profile no longer exists.");

    const now = Date.now();
    await ctx.db.patch(request._id, {
      status: "approved",
      reviewedAt: now,
      reviewedBy: admin._id,
    });
    await ctx.db.patch(profile._id, {
      verificationStatus: "verified",
      verifiedAt: now,
      updatedAt: now,
    });

    await logAdminAction(
      ctx,
      admin,
      "organizer.verification_approved",
      "organizer",
      profile._id,
      profile.displayName,
      { requestId: String(request._id), status: "verified" },
    );

    return { status: "verified" as const };
  },
});

/** Reject a pending request with an actionable reason. */
export const reject = mutation({
  args: { requestId: v.id("organizerVerificationRequests"), reason: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const reasonError = validateDecisionReason(args.reason);
    if (reasonError) throw new Error(reasonError);

    const request = await ctx.db.get(args.requestId);
    if (!request || request.status !== "pending") {
      throw new Error("This verification request is no longer pending.");
    }
    const profile = await ctx.db.get(request.profileId);
    if (!profile) throw new Error("The organizer profile no longer exists.");

    const now = Date.now();
    await ctx.db.patch(request._id, {
      status: "rejected",
      reviewedAt: now,
      reviewedBy: admin._id,
      decisionReason: args.reason.trim(),
    });
    await ctx.db.patch(profile._id, {
      verificationStatus: "rejected",
      verifiedAt: undefined,
      updatedAt: now,
    });

    await logAdminAction(
      ctx,
      admin,
      "organizer.verification_rejected",
      "organizer",
      profile._id,
      profile.displayName,
      { requestId: String(request._id), status: "rejected" },
    );

    return { status: "rejected" as const };
  },
});

/** Revoke an existing verification; the badge disappears immediately. */
export const revoke = mutation({
  args: { profileId: v.id("organizerProfiles"), reason: v.string() },
  handler: async (ctx, args) => {
    const admin = await requireAdmin(ctx);
    const reasonError = validateDecisionReason(args.reason);
    if (reasonError) throw new Error(reasonError);

    const profile = await ctx.db.get(args.profileId);
    if (!profile) throw new Error("The organizer profile no longer exists.");
    if (profile.verificationStatus !== "verified") {
      throw new Error("This organizer is not currently verified.");
    }

    const now = Date.now();
    await ctx.db.patch(profile._id, {
      verificationStatus: "revoked",
      verifiedAt: undefined,
      updatedAt: now,
    });

    await logAdminAction(
      ctx,
      admin,
      "organizer.verification_revoked",
      "organizer",
      profile._id,
      profile.displayName,
      { status: "revoked" },
    );

    return { status: "revoked" as const };
  },
});
