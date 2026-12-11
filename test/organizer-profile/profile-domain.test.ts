import { describe, expect, test } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  PROFILE_LIMITS,
  RESERVED_SLUGS,
  isVerifiedProfile,
  suggestSlug,
  toPublicOrganizerProfile,
  validateDecisionReason,
  validateOrganizerProfile,
  validateSlug,
  validateVerificationRequest,
} from "../../lib/organizerProfile";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "../..");

function readSource(relative: string): string {
  return fs.readFileSync(path.join(PROJECT_ROOT, relative), "utf8");
}

function validProfile() {
  return {
    displayName: "Lagos Tech Collective",
    slug: "lagos-tech-collective",
    bio: "We run monthly meetups for engineers in Lagos.",
    logoUrl: "https://cdn.example.com/logo.png",
    websiteUrl: "https://lagostech.example.com",
    location: { city: "Lagos", country: "Nigeria" },
    contactEmail: "hello@lagostech.example.com",
  };
}

describe("AC-003/TEST-101: profile field validation", () => {
  test("AC-003 TEST-101-01: a fully valid profile normalizes to trimmed values", () => {
    const result = validateOrganizerProfile({
      ...validProfile(),
      displayName: "  Lagos Tech Collective  ",
      bio: "  We run monthly meetups.  ",
      slug: "Lagos-Tech-Collective",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      displayName: "Lagos Tech Collective",
      bio: "We run monthly meetups.",
      slug: "lagos-tech-collective",
    });
  });

  test("AC-003 TEST-101-02: blank optional fields produce no empty-string values", () => {
    const result = validateOrganizerProfile({
      displayName: "Solo Organizer",
      slug: "solo-organizer",
      bio: "",
      logoUrl: "   ",
      websiteUrl: "",
      contactEmail: "",
      location: { city: " ", country: "" },
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.logoUrl).toBeUndefined();
    expect(result.value.websiteUrl).toBeUndefined();
    expect(result.value.contactEmail).toBeUndefined();
    expect(result.value.location).toBeUndefined();
  });

  test("AC-003 TEST-101-03: a blank or overlong display name reports a field error", () => {
    const blank = validateOrganizerProfile({ ...validProfile(), displayName: " " });
    expect(blank.ok).toBe(false);
    if (blank.ok) return;
    expect(blank.errors.displayName).toMatch(
      new RegExp(`${PROFILE_LIMITS.displayNameMin}-${PROFILE_LIMITS.displayNameMax}`),
    );

    const long = validateOrganizerProfile({
      ...validProfile(),
      displayName: "L".repeat(PROFILE_LIMITS.displayNameMax + 1),
    });
    expect(long.ok).toBe(false);
    if (long.ok) return;
    expect(long.errors.displayName).toBeDefined();
  });

  test("AC-003 TEST-101-04: an overlong bio is rejected at the shared bound", () => {
    const boundary = validateOrganizerProfile({
      ...validProfile(),
      bio: "b".repeat(PROFILE_LIMITS.bioMax),
    });
    expect(boundary.ok).toBe(true);

    const over = validateOrganizerProfile({
      ...validProfile(),
      bio: "b".repeat(PROFILE_LIMITS.bioMax + 1),
    });
    expect(over.ok).toBe(false);
    if (over.ok) return;
    expect(over.errors.bio).toContain(String(PROFILE_LIMITS.bioMax));
  });

  test("AC-003 TEST-101-05: non-HTTPS, credential-bearing, and malformed URLs are rejected", () => {
    for (const websiteUrl of [
      "http://insecure.example.com",
      "javascript:alert(1)",
      "not a url",
      "https://user:pass@example.com",
    ]) {
      const result = validateOrganizerProfile({ ...validProfile(), websiteUrl });
      expect(result.ok, websiteUrl).toBe(false);
      if (result.ok) return;
      expect(result.errors.websiteUrl).toBeDefined();
    }
  });

  test("AC-003 TEST-101-06: an overlong logo URL is rejected", () => {
    const result = validateOrganizerProfile({
      ...validProfile(),
      logoUrl: `https://example.com/${"a".repeat(PROFILE_LIMITS.urlMax)}.png`,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.logoUrl).toContain(String(PROFILE_LIMITS.urlMax));
  });

  test("AC-003 TEST-101-07: malformed contact emails are rejected and blank is allowed", () => {
    for (const contactEmail of ["not-an-email", "a@b", "two words@example.com"]) {
      const result = validateOrganizerProfile({ ...validProfile(), contactEmail });
      expect(result.ok, contactEmail).toBe(false);
    }

    const blank = validateOrganizerProfile({ ...validProfile(), contactEmail: "" });
    expect(blank.ok).toBe(true);
  });

  test("AC-003 TEST-101-08: a half-filled location is rejected", () => {
    const onlyCity = validateOrganizerProfile({
      ...validProfile(),
      location: { city: "Lagos", country: "" },
    });
    expect(onlyCity.ok).toBe(false);
    if (onlyCity.ok) return;
    expect(onlyCity.errors.city).toMatch(/both/i);

    const onlyCountry = validateOrganizerProfile({
      ...validProfile(),
      location: { city: "", country: "Nigeria" },
    });
    expect(onlyCountry.ok).toBe(false);
  });

  test("AC-003 TEST-101-09: control characters are rejected in free-text fields", () => {
    const result = validateOrganizerProfile({
      ...validProfile(),
      bio: "hello\u0000world",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.bio).toMatch(/control/i);
  });

  test("AC-003 TEST-101-10: every failing field is reported at once before any write", () => {
    const result = validateOrganizerProfile({
      displayName: "",
      slug: "BAD SLUG",
      bio: "b".repeat(PROFILE_LIMITS.bioMax + 5),
      websiteUrl: "http://insecure.example.com",
      contactEmail: "nope",
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors).sort()).toEqual(
      ["bio", "contactEmail", "displayName", "slug", "websiteUrl"].sort(),
    );
  });
});

describe("AC-004/TEST-102: slug rules", () => {
  test("AC-004 TEST-102-11: canonical kebab-case slugs are accepted", () => {
    for (const slug of ["lagos-tech", "abc", "a1-b2-c3", "x".repeat(PROFILE_LIMITS.slugMax)]) {
      expect(validateSlug(slug), slug).toBeNull();
    }
  });

  test("AC-004 TEST-102-12: malformed or out-of-bounds slugs are rejected", () => {
    for (const slug of [
      "ab",
      "Uppercase",
      "has space",
      "double--hyphen",
      "-leading",
      "trailing-",
      "under_score",
      "x".repeat(PROFILE_LIMITS.slugMax + 1),
      "",
    ]) {
      expect(validateSlug(slug), slug).not.toBeNull();
    }
  });

  test("AC-004 TEST-102-13: reserved slugs are rejected", () => {
    for (const slug of ["admin", "events", "organizers", "sign-in"]) {
      expect(RESERVED_SLUGS.has(slug), slug).toBe(true);
      expect(validateSlug(slug), slug).toMatch(/reserved/i);
    }
  });

  test("AC-004 TEST-102-14: a display name yields a canonical slug suggestion", () => {
    expect(suggestSlug("  Lagos Tech Collective!  ")).toBe("lagos-tech-collective");
    expect(suggestSlug("A/B & C")).toBe("a-b-c");
  });
});

describe("AC-009/TEST-103: badge eligibility requires a published, verified profile", () => {
  test("AC-009 TEST-103-15: only published + verified is eligible", () => {
    expect(isVerifiedProfile({ isPublished: true, verificationStatus: "verified" })).toBe(true);
    expect(isVerifiedProfile({ isPublished: false, verificationStatus: "verified" })).toBe(false);
  });

  test("AC-009 TEST-103-16: every non-verified status is ineligible", () => {
    for (const verificationStatus of ["unverified", "pending", "rejected", "revoked"] as const) {
      expect(isVerifiedProfile({ isPublished: true, verificationStatus }), verificationStatus).toBe(false);
    }
  });
});

describe("AC-010/TEST-104: public projection is an explicit allow-list", () => {
  test("AC-010 TEST-104-17: the projection keeps public fields and drops private ones", () => {
    const projected = toPublicOrganizerProfile({
      slug: "lagos-tech-collective",
      displayName: "Lagos Tech Collective",
      bio: "Monthly meetups.",
      logoUrl: "https://cdn.example.com/logo.png",
      websiteUrl: "https://lagostech.example.com",
      location: { city: "Lagos", country: "Nigeria" },
      contactEmail: "hello@lagostech.example.com",
      isPublished: true,
      verificationStatus: "verified",
      upcomingEvents: [
        {
          title: "Meetup 1",
          slug: "meetup-1",
          startDate: 1,
          endDate: 2,
          timezone: "Africa/Lagos",
          category: "tech",
        },
      ],
      pastEvents: [],
      legalName: "Lagos Tech Ltd",
      businessEmail: "billing@lagostech.example.com",
      evidenceNote: "CAC registration RC-123456",
      decisionReason: "Private operator note",
      reviewedBy: "user_admin",
    } as Parameters<typeof toPublicOrganizerProfile>[0]);

    expect(Object.keys(projected).sort()).toEqual(
      [
        "bio",
        "contactEmail",
        "displayName",
        "isVerified",
        "location",
        "logoUrl",
        "pastEvents",
        "slug",
        "upcomingEvents",
        "websiteUrl",
      ].sort(),
    );
    expect(projected.isVerified).toBe(true);

    const serialized = JSON.stringify(projected);
    expect(serialized).not.toContain("Lagos Tech Ltd");
    expect(serialized).not.toContain("billing@lagostech.example.com");
    expect(serialized).not.toContain("RC-123456");
    expect(serialized).not.toContain("Private operator note");
    expect(serialized).not.toContain("user_admin");
  });

  test("AC-010 TEST-104-18: an unpublished profile is never marked verified", () => {
    const projected = toPublicOrganizerProfile({
      slug: "draft-organizer",
      displayName: "Draft Organizer",
      bio: "",
      isPublished: false,
      verificationStatus: "verified",
      upcomingEvents: [],
      pastEvents: [],
    });

    expect(projected.isVerified).toBe(false);
  });
});

describe("AC-011/TEST-105: verification request validation", () => {
  test("AC-011 TEST-105-19: a valid request is normalized", () => {
    const result = validateVerificationRequest({
      legalName: "  Lagos Tech Ltd  ",
      businessEmail: "  Billing@LagosTech.example.com ",
      businessUrl: "https://lagostech.example.com",
      evidenceNote: "  CAC registration RC-123456, verifiable on the CAC portal.  ",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.legalName).toBe("Lagos Tech Ltd");
    expect(result.value.businessEmail).toBe("billing@lagostech.example.com");
    expect(result.value.businessUrl).toBe("https://lagostech.example.com");
    expect(result.value.evidenceNote).toBe(
      "CAC registration RC-123456, verifiable on the CAC portal.",
    );
  });

  test("AC-011 TEST-105-20: short evidence, missing email, and non-HTTPS URL are rejected", () => {
    const result = validateVerificationRequest({
      legalName: "Lagos Tech Ltd",
      businessEmail: "",
      businessUrl: "http://lagostech.example.com",
      evidenceNote: "too short",
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.businessEmail).toBeDefined();
    expect(result.errors.businessUrl).toBeDefined();
    expect(result.errors.evidenceNote).toContain(String(PROFILE_LIMITS.evidenceMin));
  });

  test("AC-011 TEST-105-21: overlong evidence and legal name are rejected", () => {
    const result = validateVerificationRequest({
      legalName: "L".repeat(PROFILE_LIMITS.legalNameMax + 1),
      businessEmail: "billing@lagostech.example.com",
      evidenceNote: "e".repeat(PROFILE_LIMITS.evidenceMax + 1),
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.legalName).toBeDefined();
    expect(result.errors.evidenceNote).toBeDefined();
  });
});

describe("AC-015/TEST-106: decision reasons", () => {
  test("AC-015 TEST-106-22: reasons must be 3-500 characters and control-free", () => {
    expect(validateDecisionReason("no")).not.toBeNull();
    expect(validateDecisionReason("Business email could not be verified")).toBeNull();
    expect(validateDecisionReason("r".repeat(PROFILE_LIMITS.reasonMax + 1))).not.toBeNull();
    expect(validateDecisionReason("bad\u0007reason")).toMatch(/control/i);
  });
});

describe("NFR-006/NFR-007/TEST-107: no new configuration or transport is introduced", () => {
  const featureSources = [
    "lib/organizerProfile.ts",
    "convex/organizerProfiles.ts",
    "convex/organizerVerification.ts",
    "components/organizers/VerifiedBadge.tsx",
    "components/organizers/OrganizerProfileForm.tsx",
    "components/organizers/OrganizerProfileView.tsx",
    "components/organizers/VerificationRequestForm.tsx",
    "components/organizers/VerificationQueue.tsx",
    "app/(public)/organizers/[slug]/page.tsx",
    "app/(main)/organizer/profile/page.tsx",
    "app/(main)/organizer/verification/page.tsx",
    "app/admin/verifications/page.tsx",
  ];

  test("NFR-006 TEST-107-23: feature sources read no new environment variables or secret files", () => {
    for (const file of featureSources) {
      const source = readSource(file);
      expect(source, file).not.toMatch(/process\.env/);
      expect(source, file).not.toMatch(/dotenv/);
    }
  });

  test("NFR-007 TEST-107-24: only HTTPS URLs are accepted, so no new transport is added", () => {
    const source = readSource("lib/organizerProfile.ts");
    expect(source).toContain('url.protocol !== "https:"');
    expect(source).not.toContain("http://");
  });
});