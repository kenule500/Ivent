
import { defineSchema, defineTable } from "convex/server";
import {v} from "convex/values";

export default defineSchema({
    //Users Table
    users: defineTable({
        name: v.string(),
        tokenIdentifier: v.string(),
        email: v.string(),
        image: v.optional(v.string()),

        role: v.optional(v.union(v.literal("user"), v.literal("admin"), v.literal("super_admin"))),
        banned: v.optional(v.boolean()),

        preferences: v.optional(
            v.object({
                emailOnNewEvent: v.boolean(),
                emailOnNewRegistration: v.boolean(),
                emailOnNewAdminInvite: v.boolean(),
                emailOnNewUser: v.boolean(),
            })
        ),
        //onboarding
        hasCompletedOnboarding: v.boolean(),

        location: v.optional(
            v.object({
                city: v.string(),
                state: v.optional(v.string()),
                country: v.string(),
            })
        ),
        interests: v.optional(v.array(v.string())),

        freeEventsCreated: v.number(),

        createdAt: v.optional(v.number()),
        updatedAt: v.optional(v.number()),
    })
    .index("by_token", ["tokenIdentifier"])
    .index("by_createdAt", ["createdAt"]),


    events: defineTable({
        title: v.string(),
        description: v.string(),
        slug: v.string(),

        //Organizer
        organizerId: v.id("users"),
        organizerName: v.string(),

        //Event Details
        category: v.string(),
        tags: v.optional(v.array(v.string())),


        //Date and Time
        startDate: v.number(),
        endDate: v.number(),
        timezone: v.string(),

        //Location
        locationType: v.union(v.literal("physical"), v.literal("online")),
        venue: v.optional(v.string()),
        address: v.optional(v.string()),
        city: v.optional(v.string()),
        state: v.optional(v.string()),
        country: v.optional(v.string()),


        //capacity and ticketing
        capacity: v.number(),
        ticketType: v.union(v.literal("free"), v.literal("paid")),
        ticketPrice: v.optional(v.number()),
        // ISO 4217 code, snapshotted when the event is created (FR-001).
        currency: v.optional(v.string()),
        registrationCount: v.number(),

        //customization
        coverImage: v.optional(v.string()),
        themeColor: v.optional(v.string()),

        //sponsors
        sponsors: v.optional(
            v.array(
                v.object({
                    name: v.string(),
                    logo: v.optional(v.string()),
                })
            )
        ),

        // Custom registration questions (BP-007). Optional so existing events stay
        // valid without a backfill. Definitions live in event order and are never
        // deleted: archiving is a soft state that preserves historical answers.
        registrationQuestions: v.optional(
          v.array(
            v.object({
              questionId: v.string(),
              label: v.string(),
              helpText: v.optional(v.string()),
              type: v.union(
                v.literal("short_text"),
                v.literal("long_text"),
                v.literal("single_select"),
                v.literal("checkbox")
              ),
              required: v.boolean(),
              options: v.optional(v.array(v.string())),
              position: v.number(),
              archivedAt: v.optional(v.number()),
            })
          )
        ),

        //Lifecycle (BP-009). Optional so existing rows stay valid without a backfill;
        //an absent status reads as "published".
        status: v.optional(v.union(v.literal("published"), v.literal("cancelled"))),
        cancelledAt: v.optional(v.number()),
        cancelledBy: v.optional(v.id("users")),
        // Bumped on every change that notifies attendees, so a later change sends again.
        eventRevision: v.optional(v.number()),
        // Set while a notice fan-out is still being drained (NFR-002).
        pendingNoticeTemplate: v.optional(v.string()),
        pendingNoticeRevision: v.optional(v.number()),
        pendingNoticeCursor: v.optional(v.number()),
        pendingNoticePreviousDate: v.optional(v.number()),

//Timestamps
        createdAt: v.optional(v.number()),
        updatedAt: v.optional(v.number()),
    })
    .index("by_organizer", ["organizerId"])
    .index("by_organizer_startDate", ["organizerId", "startDate"])
.index("by_status_startDate", ["status", "startDate"])
.index("by_pendingNotice", ["pendingNoticeTemplate"])
    .index("by_slug", ["slug"])
    .index("by_category", ["category"])
    .index("by_startDate", ["startDate"])
    .index("by_category_startDate", ["category", "startDate"])
    .index("by_city_startDate", ["city", "startDate"])
    .index("by_state_startDate", ["state", "startDate"])
    .searchIndex("search_title", {
        searchField: "title",
    }),

    registrations: defineTable({
        eventId: v.id("events"),
        userId: v.id("users"),

        //Attendee Details
        attendeeName: v.string(),
        attendeeEmail: v.string(),

        //QR Code 
        qrCode: v.string(),

        //Check-in Status
        checkedIn: v.boolean(),
        checkedInAt: v.optional(v.number()),

        //status
        status: v.union(v.literal("confirmed"), v.literal("cancelled")),

        // Lifecycle email preference (BP-001). Absent means "receives
        // reminders and follow-ups"; the confirmation is never suppressed.
        emailOptOut: v.optional(v.boolean()),

        // Custom registration question answers (BP-007). Only non-empty answers are
        // stored; text and single-select hold one value, checkbox holds selected texts.
        answers: v.optional(
          v.array(
            v.object({
              questionId: v.string(),
              values: v.array(v.string()),
            })
          )
        ),

        registeredAt: v.number()
    })
    .index("by_event", ["eventId"])
    .index("by_user", ["userId"])
    .index("by_event_user", ["eventId", "userId"])
    .index("by_qrCode", ["qrCode"])
    .index("by_registeredAt", ["registeredAt"])
    .index("by_event_status", ["eventId", "status"]),

    // convex/schema.ts (Add this table)
    adminInvites: defineTable({
        email: v.string(),
        inviteCode: v.string(),
        
        // Status enum instead of just "used" boolean
        status: v.union(
            v.literal("pending"),
            v.literal("accepted"),
            v.literal("expired"),
            v.literal("revoked")
        ),
        
        // Who created it
        createdBy: v.id("users"),
        createdAt: v.number(),
        
        // Expiry timestamp
        expiresAt: v.number(),
        
        // Who accepted it (if accepted)
        acceptedBy: v.optional(v.id("users")),
        acceptedAt: v.optional(v.number()),
        
        // Who revoked it (if revoked)
        revokedBy: v.optional(v.id("users")),
        revokedAt: v.optional(v.number()),
        })
        .index("by_email", ["email"])
        .index("by_inviteCode", ["inviteCode"])
        .index("by_status", ["status"]),
    
    // Per-event team membership. The owner is always events.organizerId and is
// intentionally NOT represented here; this table only holds delegated roles.
eventMembers: defineTable({
 eventId: v.id("events"),
 userId: v.id("users"),
 role: v.union(v.literal("co_organizer"), v.literal("check_in")),
 invitedBy: v.id("users"),
 createdAt: v.number(),
 updatedAt: v.number(),
})
 .index("by_event", ["eventId"])
 .index("by_user", ["userId"])
 .index("by_event_user", ["eventId", "userId"]),

// Invitations store only a SHA-256 hash of the single-use token.
eventInvites: defineTable({
 eventId: v.id("events"),
 email: v.string(),
 role: v.union(v.literal("co_organizer"), v.literal("check_in")),
 tokenHash: v.string(),
 status: v.union(
 v.literal("pending"),
 v.literal("accepted"),
 v.literal("revoked"),
 v.literal("declined")
 ),
 invitedBy: v.id("users"),
 expiresAt: v.number(),
 acceptedAt: v.optional(v.number()),
 acceptedBy: v.optional(v.id("users")),
 revokedAt: v.optional(v.number()),
 lastSentAt: v.optional(v.number()),
 createdAt: v.number(),
 updatedAt: v.number(),
})
 .index("by_tokenHash", ["tokenHash"])
 .index("by_event", ["eventId"])
 .index("by_event_email", ["eventId", "email"]),

    // Public organizer identity and operator-reviewed verification (BP-012).
    // Optional for existing users: one profile per organizer, created on demand.
    organizerProfiles: defineTable({
        userId: v.id("users"),
        slug: v.string(),
        displayName: v.string(),
        bio: v.string(),
        logoUrl: v.optional(v.string()),
        websiteUrl: v.optional(v.string()),
        location: v.optional(
            v.object({
                city: v.string(),
                country: v.string(),
            })
        ),
        contactEmail: v.optional(v.string()),
        isPublished: v.boolean(),
        publishedAt: v.optional(v.number()),
        verificationStatus: v.union(
            v.literal("unverified"),
            v.literal("pending"),
            v.literal("verified"),
            v.literal("rejected"),
            v.literal("revoked")
        ),
        verifiedAt: v.optional(v.number()),
        createdAt: v.number(),
        updatedAt: v.number(),
    })
        .index("by_user", ["userId"])
        .index("by_slug", ["slug"])
        .index("by_verification", ["verificationStatus"]),

    // Private verification evidence. Never returned by a public projection.
    organizerVerificationRequests: defineTable({
        profileId: v.id("organizerProfiles"),
        userId: v.id("users"),
        legalName: v.string(),
        businessEmail: v.string(),
        businessUrl: v.optional(v.string()),
        evidenceNote: v.string(),
        status: v.union(
            v.literal("pending"),
            v.literal("approved"),
            v.literal("rejected"),
            v.literal("withdrawn")
        ),
        submittedAt: v.number(),
        reviewedAt: v.optional(v.number()),
        reviewedBy: v.optional(v.id("users")),
        decisionReason: v.optional(v.string()),
    })
        .index("by_profile", ["profileId"])
        .index("by_user", ["userId"])
        .index("by_user_status", ["userId", "status"])
        .index("by_status_submitted", ["status", "submittedAt"]),

auditLogs: defineTable({
        // Who performed the action
        actorId: v.id("users"),
        actorName: v.string(),
        actorEmail: v.string(),
        
        // What they did
        action: v.union(
            v.literal("event.deleted"),
            v.literal("user.banned"),
            v.literal("user.unbanned"),
            v.literal("user.role_changed"),
            v.literal("invite.created"),
            v.literal("invite.revoked"),
            v.literal("invite.resent"),
            v.literal("invite.deleted"),
            v.literal("registration.cancelled"),
            v.literal("settings.updated"),
            v.literal("announcement.sent"),
            v.literal("feedback.updated"),
            v.literal("feedback.deleted"),
            v.literal("export.generated"),
            v.literal("maintenance.changed"),
 v.literal("event_team.invite_created"),
 v.literal("event_team.invite_resent"),
 v.literal("event_team.invite_revoked"),
 v.literal("event_team.invite_accepted"),
 v.literal("event_team.invite_declined"),
 v.literal("event_team.member_role_changed"),
 v.literal("event_team.member_removed"),
v.literal("event.updated"),
v.literal("event.cancelled"),
    v.literal("event.reinstated"),
    v.literal("event.questions_updated"),
    v.literal("organizer.profile_updated"),
    v.literal("organizer.profile_published"),
    v.literal("organizer.profile_unpublished"),
    v.literal("organizer.verification_submitted"),
    v.literal("organizer.verification_withdrawn"),
    v.literal("organizer.verification_approved"),
    v.literal("organizer.verification_rejected"),
    v.literal("organizer.verification_revoked")
        ),
        
        // What they acted on
        targetType: v.union(
            v.literal("event"),
            v.literal("user"),
            v.literal("invite"),
            v.literal("registration"),
            v.literal("settings"),
            v.literal("announcement"),
            v.literal("feedback"),
            v.literal("export"),
            v.literal("organizer")
        ),
        targetId: v.string(),
        targetLabel: v.string(), // e.g. event title, user email, invite code
        
        // Optional extra context
        metadata: v.optional(v.any()),
        
        // When
        createdAt: v.number(),
        })
        .index("by_createdAt", ["createdAt"])
        .index("by_actor", ["actorId"])
        .index("by_action", ["action"])
 .index("by_target", ["targetType", "targetId", "createdAt"]),

    // Platform-wide defaults, feature flags, and maintenance mode (singleton: key = "global")
    platformSettings: defineTable({
        key: v.string(),
        defaultCountry: v.string(),
        defaultCurrency: v.string(),
        defaultTimezone: v.string(),
        maintenanceMode: v.boolean(),
        maintenanceMessage: v.optional(v.string()),
        featureFlags: v.object({
            commandPalette: v.boolean(),
            reports: v.boolean(),
            broadcasts: v.boolean(),
            feedbackInbox: v.boolean(),
            systemHealth: v.boolean(),
        }),
        updatedBy: v.id("users"),
        updatedAt: v.number(),
    }).index("by_key", ["key"]),

    // Broadcast announcements
    announcements: defineTable({
        subject: v.string(),
        body: v.string(),
        audienceType: v.union(
            v.literal("all"),
            v.literal("organizers"),
            v.literal("event"),
            v.literal("admins")
        ),
        audienceEventId: v.optional(v.id("events")),
        recipientCount: v.number(),
        sentCount: v.number(),
        failedCount: v.number(),
        status: v.union(
            v.literal("draft"),
            v.literal("sending"),
            v.literal("sent"),
            v.literal("partial"),
            v.literal("failed")
        ),
        createdBy: v.id("users"),
        createdAt: v.number(),
        sentAt: v.optional(v.number()),
    })
    .index("by_createdAt", ["createdAt"])
    .index("by_status", ["status"]),

    // Per-recipient broadcast delivery outcomes
    announcementDeliveries: defineTable({
        announcementId: v.id("announcements"),
        email: v.string(),
        status: v.union(v.literal("sent"), v.literal("failed")),
        error: v.optional(v.string()),
        createdAt: v.number(),
    })
    .index("by_announcement", ["announcementId"])
    .index("by_status_createdAt", ["status", "createdAt"]),

    // Internal support and abuse reports
    feedback: defineTable({
        type: v.union(
            v.literal("bug"),
            v.literal("feature"),
            v.literal("abuse"),
            v.literal("other")
        ),
        eventId: v.optional(v.id("events")),
        userId: v.id("users"),
        userEmail: v.string(),
        message: v.string(),
        status: v.union(
            v.literal("open"),
            v.literal("in_review"),
            v.literal("resolved"),
            v.literal("dismissed")
        ),
        priority: v.union(
            v.literal("low"),
            v.literal("normal"),
            v.literal("high")
        ),
        adminNotes: v.array(
            v.object({
                authorId: v.id("users"),
                authorName: v.string(),
                body: v.string(),
                createdAt: v.number(),
            })
        ),
        createdAt: v.number(),
        updatedAt: v.number(),
        resolvedBy: v.optional(v.id("users")),
        resolvedAt: v.optional(v.number()),
    })
    .index("by_status_createdAt", ["status", "createdAt"])
    .index("by_type", ["type"])
    .index("by_event", ["eventId"])
    .index("by_user", ["userId"]),

    // Email delivery log used by the health panel and the action queue
    emailEvents: defineTable({
        template: v.union(
            v.literal("invite"),
            v.literal("announcement"),
            v.literal("registration_confirmation"),
 v.literal("team_invite"),
            v.literal("reminder_24h"),
            v.literal("post_event_thankyou"),
            v.literal("feedback_request"),
 v.literal("reschedule_notice"),
 v.literal("event_cancelled")
        ),
        recipient: v.string(),
        status: v.union(
            v.literal("sent"),
            v.literal("failed"),
            v.literal("queued")
        ),
        error: v.optional(v.string()),
        createdAt: v.number(),
 previousEventDate: v.optional(v.number()),

        // Lifecycle delivery (BP-001): which registration this belongs to, the
        // key that makes a send idempotent, and how many attempts it took.
        registrationId: v.optional(v.id("registrations")),
        idempotencyKey: v.optional(v.string()),
        attempts: v.optional(v.number()),
    })
    .index("by_createdAt", ["createdAt"])
    .index("by_status_createdAt", ["status", "createdAt"])
    .index("by_idempotencyKey", ["idempotencyKey"])
    .index("by_registration", ["registrationId"]),

    // Cron heartbeats
    cronRuns: defineTable({
        name: v.string(),
        lastRunAt: v.number(),
        status: v.union(v.literal("success"), v.literal("failed")),
        error: v.optional(v.string()),
        processed: v.number(),
    }).index("by_name", ["name"]),

    // Rate-limit rejections, used only as a count signal in system health
    rateLimitRejections: defineTable({
        bucket: v.string(),
        createdAt: v.number(),
    }).index("by_createdAt", ["createdAt"]),
})