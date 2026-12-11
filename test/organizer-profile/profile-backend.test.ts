import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { createConvexTest, identityFor } from "../helpers/convex";
import { seedEvent, seedUser } from "../helpers/seed";

const owner = identityFor("token|owner", "Owner", "owner@example.com");
const rival = identityFor("token|rival", "Rival", "rival@example.com");
const admin = identityFor("token|admin", "Admin", "admin@example.com");

const validProfileArgs = {
  displayName: "Lagos Tech Collective",
  slug: "lagos-tech-collective",
  bio: "We run monthly meetups for engineers in Lagos.",
  logoUrl: "https://cdn.example.com/logo.png",
  websiteUrl: "https://lagostech.example.com",
  location: { city: "Lagos", country: "Nigeria" },
  contactEmail: "hello@lagostech.example.com",
};

const validRequestArgs = {
  legalName: "Lagos Tech Ltd",
  businessEmail: "billing@lagostech.example.com",
  businessUrl: "https://lagostech.example.com",
  evidenceNote: "CAC registration RC-123456, verifiable on the CAC public portal.",
};

async function seedBase() {
  const t = createConvexTest();
  const ids = await t.run(async (ctx) => {
    const ownerId = await seedUser(ctx, {
      name: "Owner",
      tokenIdentifier: owner.tokenIdentifier,
      email: owner.email,
      role: "user",
    });
    const rivalId = await seedUser(ctx, {
      name: "Rival",
      tokenIdentifier: rival.tokenIdentifier,
      email: rival.email,
      role: "user",
    });
    const adminId = await seedUser(ctx, {
      name: "Admin",
      tokenIdentifier: admin.tokenIdentifier,
      email: admin.email,
      role: "admin",
    });
    return { ownerId, rivalId, adminId };
  });
  return { t, ...ids };
}

describe("AC-001/TEST-101: the owner can create and update their own profile", () => {
  test("AC-001 TEST-101-01: creating a profile stores it unverified and unpublished and audits without private values", async () => {
    const { t, ownerId } = await seedBase();

    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    const profile = await t.withIdentity(owner).query(api.organizerProfiles.getMine, {});
    expect(profile).toMatchObject({
      userId: ownerId,
      displayName: "Lagos Tech Collective",
      slug: "lagos-tech-collective",
      isPublished: false,
      verificationStatus: "unverified",
    });

    const audit = await t.run(async (ctx) => ctx.db.query("auditLogs").collect());
    const entry = audit.find((row) => row.action === "organizer.profile_updated");
    expect(entry).toBeDefined();
    expect(entry?.targetType).toBe("organizer");

    const serialized = JSON.stringify(entry);
    expect(serialized).not.toContain("monthly meetups");
    expect(serialized).not.toContain("hello@lagostech.example.com");
    expect(serialized).not.toContain("RC-123456");
  });

  test("AC-001 TEST-101-02: a second save updates the same profile instead of creating another", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, {
      ...validProfileArgs,
      displayName: "Lagos Tech Guild",
      bio: "Updated bio.",
    });

    const rows = await t.run(async (ctx) => ctx.db.query("organizerProfiles").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ displayName: "Lagos Tech Guild", bio: "Updated bio." });
    expect(rows[0].isPublished).toBe(false);
    expect(rows[0].verificationStatus).toBe("unverified");
  });

  test("AC-001 TEST-101-03: getMine returns null before a profile exists", async () => {
    const { t } = await seedBase();
    await expect(
      t.withIdentity(owner).query(api.organizerProfiles.getMine, {}),
    ).resolves.toBeNull();
  });
});

describe("AC-002/TEST-102: private profile access is owner-only", () => {
  test("AC-002 TEST-102-04: unauthenticated callers are rejected and nothing is written", async () => {
    const { t } = await seedBase();

    await expect(t.mutation(api.organizerProfiles.upsert, validProfileArgs)).rejects.toThrow(
      /unauthenticated/i,
    );
    await expect(t.query(api.organizerProfiles.getMine, {})).rejects.toThrow(/unauthenticated/i);

    const rows = await t.run(async (ctx) => ctx.db.query("organizerProfiles").collect());
    expect(rows).toHaveLength(0);
  });

  test("AC-002 TEST-102-05: another organizer cannot read or change the owner profile", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    const rivalView = await t.withIdentity(rival).query(api.organizerProfiles.getMine, {});
    expect(rivalView).toBeNull();

    await t.withIdentity(rival).mutation(api.organizerProfiles.upsert, {
      ...validProfileArgs,
      slug: "rival-organizer",
      displayName: "Rival Organizer",
    });

    const ownerProfile = await t.withIdentity(owner).query(api.organizerProfiles.getMine, {});
    expect(ownerProfile?.displayName).toBe("Lagos Tech Collective");

    const rows = await t.run(async (ctx) => ctx.db.query("organizerProfiles").collect());
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.displayName === "Lagos Tech Collective")).toHaveLength(1);
  });

  test("AC-002 TEST-102-06: the admin queue is rejected for non-admins", async () => {
    const { t } = await seedBase();

    await expect(
      t.withIdentity(owner).query(api.organizerVerification.listForAdmin, {}),
    ).rejects.toThrow(/admin access required/i);
    await expect(
      t.query(api.organizerVerification.listForAdmin, {}),
    ).rejects.toThrow(/unauthenticated/i);
  });
});

describe("AC-004/TEST-103: slug uniqueness and immutability", () => {
  test("AC-004 TEST-103-07: a duplicate slug belonging to another organizer is rejected", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    await expect(
      t.withIdentity(rival).mutation(api.organizerProfiles.upsert, validProfileArgs),
    ).rejects.toThrow(/already taken/i);

    const rows = await t.run(async (ctx) => ctx.db.query("organizerProfiles").collect());
    expect(rows).toHaveLength(1);
  });

  test("AC-004 TEST-103-08: malformed and reserved slugs are rejected before any write", async () => {
    const { t } = await seedBase();

    await expect(
      t.withIdentity(owner).mutation(api.organizerProfiles.upsert, {
        ...validProfileArgs,
        slug: "admin",
      }),
    ).rejects.toThrow(/reserved/i);

    await expect(
      t.withIdentity(owner).mutation(api.organizerProfiles.upsert, {
        ...validProfileArgs,
        slug: "Not A Slug",
      }),
    ).rejects.toThrow(/lowercase/i);

    const rows = await t.run(async (ctx) => ctx.db.query("organizerProfiles").collect());
    expect(rows).toHaveLength(0);
  });

  test("AC-004 TEST-103-09: the slug cannot change after the first publish", async () => {
    const { t, ownerId } = await seedBase();
    await t.run(async (ctx) => seedEvent(ctx, ownerId));
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: true });

    await expect(
      t.withIdentity(owner).mutation(api.organizerProfiles.upsert, {
        ...validProfileArgs,
        slug: "renamed-organizer",
      }),
    ).rejects.toThrow(/cannot change/i);

    const rows = await t.run(async (ctx) => ctx.db.query("organizerProfiles").collect());
    expect(rows[0].slug).toBe("lagos-tech-collective");
  });

  test("AC-004 TEST-103-10: a draft profile may still rename its slug", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, {
      ...validProfileArgs,
      slug: "lagos-tech-guild",
    });

    const rows = await t.run(async (ctx) => ctx.db.query("organizerProfiles").collect());
    expect(rows[0].slug).toBe("lagos-tech-guild");
  });
});

describe("AC-005/TEST-104: publishing requires an owned event", () => {
  test("AC-005 TEST-104-11: publishing without an owned event is rejected", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    await expect(
      t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: true }),
    ).rejects.toThrow(/at least one event/i);

    const profile = await t.withIdentity(owner).query(api.organizerProfiles.getMine, {});
    expect(profile?.isPublished).toBe(false);
  });

  test("AC-005 TEST-104-12: publishing and unpublishing change visibility and are audited", async () => {
    const { t, ownerId } = await seedBase();
    await t.run(async (ctx) => seedEvent(ctx, ownerId));
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    const published = await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, {
      isPublished: true,
    });
    expect(published).toMatchObject({
      isPublished: true,
      path: "/organizers/lagos-tech-collective",
    });

    const publicProfile = await t.query(api.organizerProfiles.getPublicBySlug, {
      slug: "lagos-tech-collective",
    });
    expect(publicProfile).not.toBeNull();

    const unpublished = await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, {
      isPublished: false,
    });
    expect(unpublished).toMatchObject({ isPublished: false, path: null });

    await expect(
      t.query(api.organizerProfiles.getPublicBySlug, { slug: "lagos-tech-collective" }),
    ).resolves.toBeNull();

    const actions = await t.run(async (ctx) =>
      (await ctx.db.query("auditLogs").collect()).map((row) => row.action),
    );
    expect(actions).toContain("organizer.profile_published");
    expect(actions).toContain("organizer.profile_unpublished");
  });

  test("AC-005 TEST-104-13: publishing a missing profile is rejected", async () => {
    const { t } = await seedBase();
    await expect(
      t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: true }),
    ).rejects.toThrow(/create your profile/i);
  });
});

describe("AC-006/TEST-105: the public query returns the profile and bounded event lists", () => {
  test("AC-006 TEST-105-14: upcoming and past events are limited and cancelled events are excluded", async () => {
    const { t, ownerId } = await seedBase();
    const now = Date.now();

    await t.run(async (ctx) => {
      for (let index = 0; index < 26; index += 1) {
        await seedEvent(ctx, ownerId, {
          slug: `future-${index}`,
          title: `Future ${index}`,
          startDate: now + (index + 1) * 86_400_000,
          endDate: now + (index + 1) * 86_400_000 + 3_600_000,
        });
      }
      for (let index = 0; index < 14; index += 1) {
        await seedEvent(ctx, ownerId, {
          slug: `past-${index}`,
          title: `Past ${index}`,
          startDate: now - (index + 1) * 86_400_000,
          endDate: now - (index + 1) * 86_400_000 + 3_600_000,
        });
      }
      await seedEvent(ctx, ownerId, {
        slug: "cancelled-future",
        title: "Cancelled Future",
        startDate: now + 86_400_000,
        status: "cancelled",
      });
      await seedEvent(ctx, ownerId, {
        slug: "cancelled-past",
        title: "Cancelled Past",
        startDate: now - 86_400_000,
        status: "cancelled",
      });
    });

    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: true });

    const profile = await t.query(api.organizerProfiles.getPublicBySlug, {
      slug: "lagos-tech-collective",
    });

    expect(profile).not.toBeNull();
    expect(profile?.upcomingEvents).toHaveLength(24);
    expect(profile?.pastEvents).toHaveLength(12);
    expect(profile?.upcomingEvents.map((event) => event.title)).not.toContain("Cancelled Future");
    expect(profile?.pastEvents.map((event) => event.title)).not.toContain("Cancelled Past");

    const upcomingDates = profile!.upcomingEvents.map((event) => event.startDate);
    expect(upcomingDates).toEqual([...upcomingDates].sort((a, b) => a - b));
  });

  test("AC-006 TEST-105-15: public fields are returned exactly as saved", async () => {
    const { t, ownerId } = await seedBase();
    await t.run(async (ctx) => seedEvent(ctx, ownerId, { title: "Lagos Summit", slug: "lagos-summit" }));
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: true });

    const profile = await t.query(api.organizerProfiles.getPublicBySlug, {
      slug: "lagos-tech-collective",
    });

    expect(profile).toMatchObject({
      slug: "lagos-tech-collective",
      displayName: "Lagos Tech Collective",
      bio: validProfileArgs.bio,
      logoUrl: validProfileArgs.logoUrl,
      websiteUrl: validProfileArgs.websiteUrl,
      location: validProfileArgs.location,
      contactEmail: validProfileArgs.contactEmail,
      isVerified: false,
    });
    expect(profile?.upcomingEvents[0]).toMatchObject({ title: "Lagos Summit", slug: "lagos-summit" });
  });
});

describe("AC-007/TEST-106: unknown and unpublished slugs are not found", () => {
  test("AC-007 TEST-106-16: an unknown slug returns null", async () => {
    const { t } = await seedBase();
    await expect(
      t.query(api.organizerProfiles.getPublicBySlug, { slug: "does-not-exist" }),
    ).resolves.toBeNull();
  });

  test("AC-007 TEST-106-17: a draft profile is not reachable publicly", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    await expect(
      t.query(api.organizerProfiles.getPublicBySlug, { slug: "lagos-tech-collective" }),
    ).resolves.toBeNull();
  });
});

describe("AC-008/TEST-107: the public event projection links only published profiles", () => {
  test("AC-008 TEST-107-18: a published verified organizer is linked and badged", async () => {
    const { t, ownerId } = await seedBase();
    const eventId = await t.run(async (ctx) => seedEvent(ctx, ownerId, { slug: "linked-event" }));
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: true });
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    const pendingEvent = await t.query(api.events.getEventBySlug, { slug: "linked-event" });
    expect(pendingEvent?.organizerProfile).toMatchObject({
      slug: "lagos-tech-collective",
      displayName: "Lagos Tech Collective",
      isVerified: false,
    });

    const queue = await t.withIdentity(admin).query(api.organizerVerification.listForAdmin, {});
    await t.withIdentity(admin).mutation(api.organizerVerification.approve, {
      requestId: queue[0].requestId,
    });

    const verifiedEvent = await t.query(api.events.getEventBySlug, { slug: "linked-event" });
    expect(verifiedEvent?.organizerProfile).toMatchObject({
      slug: "lagos-tech-collective",
      isVerified: true,
    });

    const stored = await t.run(async (ctx) => ctx.db.get(eventId));
    expect(stored?._id).toBe(eventId);
  });

  test("AC-008 TEST-107-19: an unpublished organizer is not linked from the event page", async () => {
    const { t, ownerId } = await seedBase();
    await t.run(async (ctx) => seedEvent(ctx, ownerId, { slug: "draft-organizer-event" }));
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    const event = await t.query(api.events.getEventBySlug, { slug: "draft-organizer-event" });
    expect(event?.organizerProfile).toBeNull();
  });
});

describe("AC-009/TEST-108: the event projection never badges an ineligible organizer", () => {
  test("AC-009 TEST-108-20: verified but unpublished yields isVerified=false", async () => {
    const { t, ownerId } = await seedBase();
    await t.run(async (ctx) => seedEvent(ctx, ownerId, { slug: "unpublished-event" }));
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: true });
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    const queue = await t.withIdentity(admin).query(api.organizerVerification.listForAdmin, {});
    await t.withIdentity(admin).mutation(api.organizerVerification.approve, {
      requestId: queue[0].requestId,
    });
    await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: false });

    const event = await t.query(api.events.getEventBySlug, { slug: "unpublished-event" });
    expect(event?.organizerProfile).toBeNull();

    const published = await t.query(api.organizerProfiles.getPublicBySlug, {
      slug: "lagos-tech-collective",
    });
    expect(published).toBeNull();
  });
});

describe("AC-010/TEST-109: public responses expose only the allow-listed projection", () => {
  test("AC-010 TEST-109-21: neither the public profile nor the event projection leaks private fields", async () => {
    const { t, ownerId } = await seedBase();
    await t.run(async (ctx) => seedEvent(ctx, ownerId, { slug: "leak-check" }));
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: true });
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    const queue = await t.withIdentity(admin).query(api.organizerVerification.listForAdmin, {});
    await t.withIdentity(admin).mutation(api.organizerVerification.approve, {
      requestId: queue[0].requestId,
    });

    const serializedProfile = JSON.stringify(
      await t.query(api.organizerProfiles.getPublicBySlug, { slug: "lagos-tech-collective" }),
    );
    expect(serializedProfile).not.toContain("Lagos Tech Ltd");
    expect(serializedProfile).not.toContain("billing@lagostech.example.com");
    expect(serializedProfile).not.toContain("RC-123456");
    expect(serializedProfile).not.toContain("verificationStatus");
    expect(serializedProfile).not.toContain("userId");

    const event = await t.query(api.events.getEventBySlug, { slug: "leak-check" });
    const serializedOrganizer = JSON.stringify(event?.organizerProfile);
    expect(Object.keys(event?.organizerProfile ?? {}).sort()).toEqual(
      ["displayName", "isVerified", "slug"].sort(),
    );
    expect(serializedOrganizer).not.toContain("billing@lagostech.example.com");
  });
});

describe("AC-011/TEST-110: verification submission", () => {
  test("AC-011 TEST-110-22: a valid submission creates one pending request and sets the profile pending", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    const submitted = await t.withIdentity(owner).mutation(
      api.organizerVerification.submit,
      validRequestArgs,
    );
    expect(submitted.status).toBe("pending");

    const mine = await t.withIdentity(owner).query(api.organizerVerification.getMine, {});
    expect(mine.profileStatus).toBe("pending");
    expect(mine.request).toMatchObject({
      legalName: "Lagos Tech Ltd",
      businessEmail: "billing@lagostech.example.com",
      status: "pending",
    });

    const rows = await t.run(async (ctx) => ctx.db.query("organizerVerificationRequests").collect());
    expect(rows).toHaveLength(1);

    const audit = await t.run(async (ctx) => ctx.db.query("auditLogs").collect());
    const entry = audit.find((row) => row.action === "organizer.verification_submitted");
    expect(entry).toBeDefined();
    const serialized = JSON.stringify(entry);
    expect(serialized).not.toContain("RC-123456");
    expect(serialized).not.toContain("billing@lagostech.example.com");
    expect(serialized).not.toContain("Lagos Tech Ltd");
  });

  test("AC-011 TEST-110-23: submitting without a profile is rejected", async () => {
    const { t } = await seedBase();
    await expect(
      t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs),
    ).rejects.toThrow(/create your organizer profile/i);
  });

  test("AC-011 TEST-110-24: invalid evidence is rejected before any write", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    await expect(
      t.withIdentity(owner).mutation(api.organizerVerification.submit, {
        ...validRequestArgs,
        evidenceNote: "short",
      }),
    ).rejects.toThrow(/20-1000/);

    const rows = await t.run(async (ctx) => ctx.db.query("organizerVerificationRequests").collect());
    expect(rows).toHaveLength(0);
  });
});

describe("AC-012/TEST-111: one pending request at a time", () => {
  test("AC-012 TEST-111-25: a second submission is rejected and the first stays pending", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    await expect(
      t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs),
    ).rejects.toThrow(/already pending/i);

    const rows = await t.run(async (ctx) => ctx.db.query("organizerVerificationRequests").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("pending");
  });

  test("AC-012 TEST-111-26: withdrawing clears pending and allows a new request", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    await t.withIdentity(owner).mutation(api.organizerVerification.withdraw, {});

    const mine = await t.withIdentity(owner).query(api.organizerVerification.getMine, {});
    expect(mine.profileStatus).toBe("unverified");
    expect(mine.request?.status).toBe("withdrawn");

    await expect(
      t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs),
    ).resolves.toMatchObject({ status: "pending" });

    const actions = await t.run(async (ctx) =>
      (await ctx.db.query("auditLogs").collect()).map((row) => row.action),
    );
    expect(actions).toContain("organizer.verification_withdrawn");
  });

  test("AC-012 TEST-111-27: withdrawing with no pending request is rejected", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    await expect(
      t.withIdentity(owner).mutation(api.organizerVerification.withdraw, {}),
    ).rejects.toThrow(/no pending/i);
  });
});

describe("AC-013/TEST-112: the admin queue", () => {
  test("AC-013 TEST-112-28: admins see the private review data and organizers cannot", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    const queue = await t.withIdentity(admin).query(api.organizerVerification.listForAdmin, {});
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      legalName: "Lagos Tech Ltd",
      businessEmail: "billing@lagostech.example.com",
      businessUrl: "https://lagostech.example.com",
      status: "pending",
      profile: {
        slug: "lagos-tech-collective",
        displayName: "Lagos Tech Collective",
        isPublished: false,
      },
    });
    expect(queue[0].evidenceNote).toContain("RC-123456");
    expect(queue[0].submittedAt).toBeGreaterThan(0);

    await expect(
      t.withIdentity(rival).query(api.organizerVerification.listForAdmin, {}),
    ).rejects.toThrow(/admin access required/i);
    await expect(
      t.query(api.organizerVerification.listForAdmin, {}),
    ).rejects.toThrow(/unauthenticated/i);
  });
});

describe("AC-014/TEST-113: approval verifies the organizer", () => {
  test("AC-014 TEST-113-29: approval marks the request approved and the profile verified", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    const queue = await t.withIdentity(admin).query(api.organizerVerification.listForAdmin, {});
    await expect(
      t.withIdentity(admin).mutation(api.organizerVerification.approve, {
        requestId: queue[0].requestId,
      }),
    ).resolves.toMatchObject({ status: "verified" });

    const profile = await t.withIdentity(owner).query(api.organizerProfiles.getMine, {});
    expect(profile?.verificationStatus).toBe("verified");
    expect(profile?.verifiedAt).toBeGreaterThan(0);

    const requests = await t.run(async (ctx) => ctx.db.query("organizerVerificationRequests").collect());
    expect(requests[0].status).toBe("approved");
    expect(requests[0].reviewedAt).toBeGreaterThan(0);

    const actions = await t.run(async (ctx) =>
      (await ctx.db.query("auditLogs").collect()).map((row) => row.action),
    );
    expect(actions).toContain("organizer.verification_approved");
  });

  test("AC-014 TEST-113-30: a stale (already decided) request cannot be approved twice", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    const queue = await t.withIdentity(admin).query(api.organizerVerification.listForAdmin, {});
    await t.withIdentity(admin).mutation(api.organizerVerification.approve, {
      requestId: queue[0].requestId,
    });

    await expect(
      t.withIdentity(admin).mutation(api.organizerVerification.approve, {
        requestId: queue[0].requestId,
      }),
    ).rejects.toThrow(/no longer pending/i);
  });
});

describe("AC-015/TEST-114: rejection requires a reason and allows reapplication", () => {
  test("AC-015 TEST-114-31: rejecting records the reason and the organizer sees it", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    const queue = await t.withIdentity(admin).query(api.organizerVerification.listForAdmin, {});
    await expect(
      t.withIdentity(admin).mutation(api.organizerVerification.reject, {
        requestId: queue[0].requestId,
        reason: "no",
      }),
    ).rejects.toThrow(/3-500/);

    await t.withIdentity(admin).mutation(api.organizerVerification.reject, {
      requestId: queue[0].requestId,
      reason: "The business email domain does not match the website.",
    });

    const mine = await t.withIdentity(owner).query(api.organizerVerification.getMine, {});
    expect(mine.profileStatus).toBe("rejected");
    expect(mine.request?.status).toBe("rejected");
    expect(mine.request?.decisionReason).toMatch(/domain does not match/i);

    await expect(
      t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs),
    ).resolves.toMatchObject({ status: "pending" });

    const actions = await t.run(async (ctx) =>
      (await ctx.db.query("auditLogs").collect()).map((row) => row.action),
    );
    expect(actions).toContain("organizer.verification_rejected");
  });

  test("AC-015 TEST-114-32: a rejected organizer renders no badge on the public profile", async () => {
    const { t, ownerId } = await seedBase();
    await t.run(async (ctx) => seedEvent(ctx, ownerId, { slug: "rejected-event" }));
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: true });
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    const queue = await t.withIdentity(admin).query(api.organizerVerification.listForAdmin, {});
    await t.withIdentity(admin).mutation(api.organizerVerification.reject, {
      requestId: queue[0].requestId,
      reason: "Evidence could not be confirmed with the registry.",
    });

    const profile = await t.query(api.organizerProfiles.getPublicBySlug, {
      slug: "lagos-tech-collective",
    });
    expect(profile?.isVerified).toBe(false);

    const event = await t.query(api.events.getEventBySlug, { slug: "rejected-event" });
    expect(event?.organizerProfile?.isVerified).toBe(false);
  });
});

describe("AC-016/TEST-115: revocation removes the badge immediately", () => {
  test("AC-016 TEST-115-33: revoking a verified profile removes badge eligibility everywhere", async () => {
    const { t, ownerId } = await seedBase();
    await t.run(async (ctx) => seedEvent(ctx, ownerId, { slug: "revoked-event" }));
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    await t.withIdentity(owner).mutation(api.organizerProfiles.setPublished, { isPublished: true });
    await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);

    const queue = await t.withIdentity(admin).query(api.organizerVerification.listForAdmin, {});
    await t.withIdentity(admin).mutation(api.organizerVerification.approve, {
      requestId: queue[0].requestId,
    });

    const profileBefore = await t.query(api.organizerProfiles.getPublicBySlug, {
      slug: "lagos-tech-collective",
    });
    expect(profileBefore?.isVerified).toBe(true);

    const stored = await t.run(async (ctx) =>
      ctx.db
        .query("organizerProfiles")
        .withIndex("by_slug", (q) => q.eq("slug", "lagos-tech-collective"))
        .unique(),
    );

    await expect(
      t.withIdentity(admin).mutation(api.organizerVerification.revoke, {
        profileId: stored!._id,
        reason: "no",
      }),
    ).rejects.toThrow(/3-500/);

    await t.withIdentity(admin).mutation(api.organizerVerification.revoke, {
      profileId: stored!._id,
      reason: "Repeated misrepresentation in event listings.",
    });

    const profileAfter = await t.query(api.organizerProfiles.getPublicBySlug, {
      slug: "lagos-tech-collective",
    });
    expect(profileAfter?.isVerified).toBe(false);

    const event = await t.query(api.events.getEventBySlug, { slug: "revoked-event" });
    expect(event?.organizerProfile?.isVerified).toBe(false);

    const actions = await t.run(async (ctx) =>
      (await ctx.db.query("auditLogs").collect()).map((row) => row.action),
    );
    expect(actions).toContain("organizer.verification_revoked");

    await expect(
      t.withIdentity(admin).mutation(api.organizerVerification.revoke, {
        profileId: stored!._id,
        reason: "Revoking an already revoked profile.",
      }),
    ).rejects.toThrow(/not currently verified/i);
  });
});

describe("AC-017/TEST-116: rate limits are enforced", () => {
  test("AC-017 TEST-116-34: the eleventh profile write inside the minute is rejected", async () => {
    const { t } = await seedBase();

    for (let index = 0; index < 10; index += 1) {
      await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);
    }

    await expect(
      t.withIdentity(owner).mutation(api.organizerProfiles.upsert, {
        ...validProfileArgs,
        displayName: "Blocked Write",
      }),
    ).rejects.toThrow(/rate limit exceeded.*try again in \d+ seconds/i);

    const rows = await t.run(async (ctx) => ctx.db.query("organizerProfiles").collect());
    expect(rows[0].displayName).toBe("Lagos Tech Collective");
  });

  test("AC-017 TEST-116-35: the fourth verification submission inside the hour is rejected", async () => {
    const { t } = await seedBase();
    await t.withIdentity(owner).mutation(api.organizerProfiles.upsert, validProfileArgs);

    for (let index = 0; index < 3; index += 1) {
      await t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs);
      await t.withIdentity(owner).mutation(api.organizerVerification.withdraw, {});
    }

    await expect(
      t.withIdentity(owner).mutation(api.organizerVerification.submit, validRequestArgs),
    ).rejects.toThrow(/rate limit exceeded/i);
  });
});