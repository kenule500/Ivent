import { v } from "convex/values";
import { query } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import { secureMutation, secureQuery } from "./helpers";
import { logAdminAction } from "./audit";
import {
  PROFILE_LIMITS,
  isVerifiedProfile,
  toPublicOrganizerProfile,
  validateOrganizerProfile,
  type VerificationStatus,
} from "../lib/organizerProfile";

const profileArgs = {
  displayName: v.string(),
  slug: v.string(),
  bio: v.string(),
  logoUrl: v.optional(v.string()),
  websiteUrl: v.optional(v.string()),
  location: v.optional(
    v.object({
      city: v.string(),
      country: v.string(),
    }),
  ),
  contactEmail: v.optional(v.string()),
};

function publicEvent(event: Doc<"events">) {
  return {
    title: event.title,
    slug: event.slug,
    startDate: event.startDate,
    endDate: event.endDate,
    timezone: event.timezone,
    category: event.category,
    city: event.city,
    country: event.country,
  };
}

/** The caller's private profile, or null before they create one. */
export const getMine = secureQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("organizerProfiles")
      .withIndex("by_user", (q) => q.eq("userId", ctx.user._id))
      .unique();
  },
});

/**
 * Public profile plus bounded event lists in one query (FR-005, NFR-008).
 * The return value is an explicit allow-list; no stored document is spread.
 */
export const getPublicBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const slug = args.slug.trim().toLowerCase();
    if (!slug) return null;

    const profile = await ctx.db
      .query("organizerProfiles")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .unique();

    if (!profile || !profile.isPublished) return null;

    const now = Date.now();
    const [upcoming, past] = await Promise.all([
      ctx.db
        .query("events")
        .withIndex("by_organizer_startDate", (q) =>
          q.eq("organizerId", profile.userId).gte("startDate", now),
        )
        .order("asc")
        .filter((q) => q.neq(q.field("status"), "cancelled"))
        .take(24),
      ctx.db
        .query("events")
        .withIndex("by_organizer_startDate", (q) =>
          q.eq("organizerId", profile.userId).lt("startDate", now),
        )
        .order("desc")
        .filter((q) => q.neq(q.field("status"), "cancelled"))
        .take(12),
    ]);

    return toPublicOrganizerProfile({
      slug: profile.slug,
      displayName: profile.displayName,
      bio: profile.bio,
      logoUrl: profile.logoUrl,
      websiteUrl: profile.websiteUrl,
      location: profile.location,
      contactEmail: profile.contactEmail,
      isPublished: profile.isPublished,
      verificationStatus: profile.verificationStatus as VerificationStatus,
      upcomingEvents: upcoming.map(publicEvent),
      pastEvents: past.map(publicEvent),
    });
  },
});

/** Create or update only the caller's profile (FR-002, FR-010). */
export const upsert = secureMutation({
  args: profileArgs,
  rateLimitName: "organizerProfileWrite",
  handler: async (ctx, args) => {
    const result = validateOrganizerProfile(args);
    if (!result.ok) {
      const first = Object.values(result.errors)[0] ?? "Invalid profile.";
      throw new Error(first);
    }
    const value = result.value;
    const now = Date.now();

    const existing = await ctx.db
      .query("organizerProfiles")
      .withIndex("by_user", (q) => q.eq("userId", ctx.user._id))
      .unique();

    const slugOwner = await ctx.db
      .query("organizerProfiles")
      .withIndex("by_slug", (q) => q.eq("slug", value.slug))
      .unique();

    if (slugOwner && slugOwner._id !== existing?._id) {
      throw new Error("That profile URL is already taken.");
    }

    if (existing?.publishedAt !== undefined && existing.slug !== value.slug) {
      throw new Error("The profile URL cannot change after the first publish.");
    }

    const common = {
      displayName: value.displayName,
      slug: value.slug,
      bio: value.bio,
      logoUrl: value.logoUrl,
      websiteUrl: value.websiteUrl,
      location: value.location,
      contactEmail: value.contactEmail,
      updatedAt: now,
    };

    let profileId;
    if (existing) {
      await ctx.db.patch(existing._id, common);
      profileId = existing._id;
    } else {
      profileId = await ctx.db.insert("organizerProfiles", {
        userId: ctx.user._id,
        ...common,
        isPublished: false,
        verificationStatus: "unverified",
        createdAt: now,
      });
    }

    await logAdminAction(
      ctx,
      ctx.user,
      "organizer.profile_updated",
      "organizer",
      profileId,
      value.displayName,
      {
        created: !existing,
        fields: Object.keys(profileArgs),
        isPublished: existing?.isPublished ?? false,
      },
    );

    return { profileId, slug: value.slug, isPublished: existing?.isPublished ?? false };
  },
});

/** Publish only when the organizer owns at least one event (FR-004). */
export const setPublished = secureMutation({
  args: { isPublished: v.boolean() },
  rateLimitName: "organizerProfileWrite",
  handler: async (ctx, args) => {
    const profile = await ctx.db
      .query("organizerProfiles")
      .withIndex("by_user", (q) => q.eq("userId", ctx.user._id))
      .unique();

    if (!profile) throw new Error("Create your profile before publishing it.");

    if (args.isPublished) {
      const firstEvent = await ctx.db
        .query("events")
        .withIndex("by_organizer", (q) => q.eq("organizerId", ctx.user._id))
        .take(1);
      if (firstEvent.length === 0) {
        throw new Error("Publish at least one event before publishing your organizer profile.");
      }
    }

    const now = Date.now();
    await ctx.db.patch(profile._id, {
      isPublished: args.isPublished,
      publishedAt: profile.publishedAt ?? (args.isPublished ? now : undefined),
      updatedAt: now,
    });

    await logAdminAction(
      ctx,
      ctx.user,
      args.isPublished
        ? "organizer.profile_published"
        : "organizer.profile_unpublished",
      "organizer",
      profile._id,
      profile.displayName,
      { slug: profile.slug, isPublished: args.isPublished },
    );

    return {
      isPublished: args.isPublished,
      path: args.isPublished ? `/organizers/${profile.slug}` : null,
    };
  },
});

/** Badge eligibility is exported for the event projection and tests. */
export function badgeEligible(profile: Doc<"organizerProfiles">): boolean {
  return isVerifiedProfile({
    isPublished: profile.isPublished,
    verificationStatus: profile.verificationStatus as VerificationStatus,
  });
}

export const PROFILE_FIELD_LIMITS = PROFILE_LIMITS;
