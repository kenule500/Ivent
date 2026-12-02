import { query } from "./_generated/server";
import { v } from "convex/values";
import { Country } from "country-state-city";
import { secureMutation, secureQuery } from "./helpers";
import { normalizeCurrencyCode, resolveEventCurrency } from "../lib/currency";
import { readSettings, withDefaults } from "./platformData";
import { QueryCtx, MutationCtx } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import { requireEventCapability } from "./eventAccess";
import { logAdminAction } from "./audit";

const COUNTRY_NAMES = new Map(
  Country.getAllCountries().map((country) => [
    country.name.trim().toLowerCase(),
    country.name,
  ])
);

/** Canonical ISO 3166-1 display name; undefined when blank, throws when unknown. */
function resolveCountryName(value?: string): string | undefined {
  const candidate = value?.trim();
  if (!candidate) return undefined;

  const canonical = COUNTRY_NAMES.get(candidate.toLowerCase());
  if (!canonical) {
    throw new Error("Choose a country from the list.");
  }

  return canonical;
}

// Helper function to safely resolve cover image URLs across Unsplash, Base64, and Convex Storage IDs
async function resolveImageUrl(ctx: QueryCtx | MutationCtx, imageSource?: string) {
  if (!imageSource) return undefined;

  // Direct return for Unsplash/external HTTP URLs and Base64 strings
  if (
    imageSource.startsWith("http://") ||
    imageSource.startsWith("https://") ||
    imageSource.startsWith("data:")
  ) {
    return imageSource;
  }

  // Fallback to Convex Storage lookup only for valid storage IDs
  try {
    return (await ctx.storage.getUrl(imageSource)) ?? undefined;
  } catch {
    return undefined;
  }
}

// Generate standard upload URL for local files
export const generateUploadUrl = secureMutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const createEvent = secureMutation({
  args: {
    title: v.string(),
    description: v.string(),
    category: v.string(),
    tags: v.array(v.string()),
    startDate: v.number(),
    endDate: v.number(),
    timezone: v.string(),
    locationType: v.union(v.literal("physical"), v.literal("online")),
    venue: v.optional(v.string()),
    address: v.optional(v.string()),
    city: v.optional(v.string()),
    state: v.optional(v.string()),
    country: v.optional(v.string()),
    capacity: v.number(),
    ticketType: v.union(v.literal("free"), v.literal("paid")),
    ticketPrice: v.optional(v.number()),
    currency: v.optional(v.string()),
    coverImage: v.optional(v.string()),
    themeColor: v.optional(v.string()),
    sponsors: v.optional(
      v.array(
        v.object({
          name: v.string(),
          logo: v.optional(v.string()),
        })
      )
    ),
    hasPro: v.optional(v.boolean()),
  },
  rateLimitName: "createEventRateLimit",
  handler: async (ctx, args) => {
    const hasPro = args.hasPro ?? false;

    if (!hasPro && (ctx.user.freeEventsCreated ?? 0) >= 1) {
      throw new Error(
        "Free event limit reached. Please upgrade to Pro to create more events."
      );
    }

    const defaultColor = "#1e3a8a";
    if (!hasPro && args.themeColor && args.themeColor !== defaultColor) {
      throw new Error(
        "Custom theme colors are a Pro feature. Please upgrade to Pro."
      );
    }

    const themeColor = hasPro ? (args.themeColor ?? defaultColor) : defaultColor;

    const sponsorList = (args.sponsors ?? []).map((sponsor) => ({
      name: sponsor.name.trim(),
      logo: sponsor.logo || undefined,
    }));

    if (sponsorList.length > 6) {
      throw new Error("An event can list at most 6 sponsors.");
    }

    if (sponsorList.some((sponsor) => sponsor.name.length === 0 || sponsor.name.length > 60)) {
      throw new Error("Each sponsor needs a name between 1 and 60 characters.");
    }

    const sponsors = sponsorList.length > 0 ? sponsorList : undefined;

    const isPhysical = args.locationType === "physical";
    if (isPhysical && (!args.city?.trim() || !args.country?.trim())) {
      throw new Error("A physical event needs a city and a country.");
    }

    const country = resolveCountryName(args.country);
    const city = isPhysical ? args.city?.trim() : undefined;
    const state = isPhysical ? args.state?.trim() : undefined;

    if (args.currency !== undefined && !normalizeCurrencyCode(args.currency)) {
      throw new Error("Choose a supported currency.");
    }

    const settings = withDefaults(await readSettings(ctx));
    const currency =
      normalizeCurrencyCode(args.currency) ??
      normalizeCurrencyCode(settings.defaultCurrency) ??
      "USD";

    const slug = args.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    const {
      hasPro: _,
      themeColor: __,
      sponsors: ___,
      city: __city,
      state: __state,
      country: ___country,
      currency: ____currency,
      ...dbArgs
    } = args;

    const eventId = await ctx.db.insert("events", {
      ...dbArgs,
      city,
      state,
      country,
      currency,
      themeColor,
      sponsors,
      slug: `${slug}-${Date.now()}`,
      organizerId: ctx.user._id,
      organizerName: ctx.user.name,
      registrationCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    await ctx.db.patch(ctx.user._id, {
      freeEventsCreated: (ctx.user.freeEventsCreated ?? 0) + 1,
    });

    return eventId;
  },
});

// Helper Query: Resolves image URLs for individual components when needed
export const getImageUrl = query({
  args: { imageSource: v.optional(v.string()) },
  handler: async (ctx, args) => {
    return await resolveImageUrl(ctx, args.imageSource);
  },
});

// Public Query: Fetches event by slug and resolves image URL safely
export const getEventBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const event = await ctx.db
      .query("events")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();

    if (!event) return null;

    const coverImageUrl = await resolveImageUrl(ctx, event.coverImage);
    const sponsors = await Promise.all(
      (event.sponsors ?? []).map(async (sponsor) => ({
        name: sponsor.name,
        logoUrl: await resolveImageUrl(ctx, sponsor.logo),
      }))
    );

    const settings = withDefaults(await readSettings(ctx));

    return {
      ...event,
      currency: resolveEventCurrency(event, settings.defaultCurrency),
      coverImageUrl,
      sponsors,
    };
  },
});

// Authenticated Query: Fetches user events and resolves all image types
export const getMyEvents = secureQuery({
  args: {},
  handler: async (ctx) => {
    const [ownedEvents, memberships] = await Promise.all([
      ctx.db
        .query("events")
        .withIndex("by_organizer", (q) => q.eq("organizerId", ctx.user._id))
        .order("desc")
        .collect(),
      ctx.db
        .query("eventMembers")
        .withIndex("by_user", (q) => q.eq("userId", ctx.user._id))
        .take(100),
    ]);

    const sharedEvents = await Promise.all(
      memberships.map(async (membership) => {
        const event = await ctx.db.get(membership.eventId);
        return event ? { event, viewerRole: membership.role } : null;
      })
    );

    // Deduplicate defensively so a stale membership can never duplicate the
    // owner's event in the list.
    const entries = new Map<
      string,
      { event: Doc<"events">; viewerRole: "owner" | "co_organizer" | "check_in" }
    >();

    for (const event of ownedEvents) {
      entries.set(event._id, { event, viewerRole: "owner" });
    }
    for (const shared of sharedEvents) {
      if (!shared || entries.has(shared.event._id)) continue;
      entries.set(shared.event._id, {
        event: shared.event,
        viewerRole: shared.viewerRole,
      });
    }

    const sorted = [...entries.values()].sort(
      (a, b) =>
        (b.event.createdAt ?? b.event._creationTime) -
        (a.event.createdAt ?? a.event._creationTime)
    );

    return await Promise.all(
      sorted.map(async ({ event, viewerRole }) => {
        const coverImageUrl = await resolveImageUrl(ctx, event.coverImage);
        return {
          ...event,
          coverImageUrl,
          viewerRole,
        };
      })
    );
  },
});

// Authenticated Mutation: Deletes event and cleans up Convex storage if applicable
export const deleteEvent = secureMutation({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    // Deleting is owner-only; co-organizers intentionally lack this capability.
    const { event } = await requireEventCapability(
      ctx,
      args.eventId,
      ctx.user,
      "delete_event"
    );

    // Delete associated uploaded file from Convex storage if it's a storage ID
    if (
      event.coverImage &&
      !event.coverImage.startsWith("http") &&
      !event.coverImage.startsWith("data:")
    ) {
      try {
        await ctx.storage.delete(event.coverImage);
      } catch {
        // Silently catch if file is missing in storage
      }
    }

    // Delete storage-backed sponsor logos, ignoring external and inline images
    for (const sponsor of event.sponsors ?? []) {
      if (
        sponsor.logo &&
        !sponsor.logo.startsWith("http") &&
        !sponsor.logo.startsWith("data:")
      ) {
        try {
          await ctx.storage.delete(sponsor.logo);
        } catch {
          // Silently catch if file is missing in storage
        }
      }
    }

    // Cascading delete: Remove registrations associated with this event
    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    for (const registration of registrations) {
      await ctx.db.delete(registration._id);
    }

    // Remove delegated access and pending invitations so deleting an event
    // cannot leave orphaned grants behind.
    const [memberships, invites] = await Promise.all([
      ctx.db
        .query("eventMembers")
        .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
        .collect(),
      ctx.db
        .query("eventInvites")
        .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
        .collect(),
    ]);

    for (const membership of memberships) {
      await ctx.db.delete(membership._id);
    }
    for (const invite of invites) {
      await ctx.db.delete(invite._id);
    }

    await logAdminAction(
      ctx,
      ctx.user,
      "event.deleted",
      "event",
      args.eventId,
      event.title,
      { source: "owner" }
    );

    await ctx.db.delete(args.eventId);

    // Reclaim free event credit
    if (event.ticketType === "free" && (ctx.user.freeEventsCreated ?? 0) > 0) {
      await ctx.db.patch(ctx.user._id, {
        freeEventsCreated: ctx.user.freeEventsCreated - 1,
      });
    }

    return { success: true };
  },
});