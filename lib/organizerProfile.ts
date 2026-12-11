/**
 * Shared organizer-profile rules (BP-012).
 *
 * This module is intentionally framework-free: the Convex mutations and the
 * client forms validate with the same functions, so the browser cannot save a
 * value the server would reject (FR-003, FR-010, NFR-004).
 */

export const PROFILE_LIMITS = {
  displayNameMin: 2,
  displayNameMax: 80,
  bioMax: 500,
  slugMin: 3,
  slugMax: 60,
  urlMax: 500,
  locationMin: 2,
  locationMax: 80,
  contactEmailMax: 254,
  legalNameMin: 2,
  legalNameMax: 120,
  businessEmailMax: 254,
  evidenceMin: 20,
  evidenceMax: 1000,
  reasonMin: 3,
  reasonMax: 500,
} as const;

export const RESERVED_SLUGS = new Set([
  "admin", "api", "app", "about", "auth", "blog", "create-event", "dashboard",
  "edit", "event", "events", "explore", "help", "home", "login", "logout",
  "my-events", "my-tickets", "new", "null", "organizer", "organizers", "privacy",
  "profile", "settings", "sign-in", "sign-up", "signin", "signup", "support",
  "terms", "undefined", "verification", "www",
]);

export type VerificationStatus =
  | "unverified"
  | "pending"
  | "verified"
  | "rejected"
  | "revoked";

export type PublicOrganizerEvent = {
  title: string;
  slug: string;
  startDate: number;
  endDate: number;
  timezone: string;
  category: string;
  city?: string;
  country?: string;
};

export type PublicOrganizerProfile = {
  slug: string;
  displayName: string;
  bio: string;
  logoUrl?: string;
  websiteUrl?: string;
  location?: { city: string; country: string };
  contactEmail?: string;
  isVerified: boolean;
  upcomingEvents: PublicOrganizerEvent[];
  pastEvents: PublicOrganizerEvent[];
};

export type OrganizerProfileInput = {
  displayName: string;
  slug: string;
  bio: string;
  logoUrl?: string;
  websiteUrl?: string;
  location?: { city: string; country: string };
  contactEmail?: string;
};

export type VerificationRequestInput = {
  legalName: string;
  businessEmail: string;
  businessUrl?: string;
  evidenceNote: string;
};

export type OrganizerFieldErrors = Partial<
  Record<
    | "displayName"
    | "slug"
    | "bio"
    | "logoUrl"
    | "websiteUrl"
    | "city"
    | "country"
    | "contactEmail"
    | "legalName"
    | "businessEmail"
    | "businessUrl"
    | "evidenceNote"
    | "reason",
    string
  >
>;

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: OrganizerFieldErrors };

const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F-\u009F]/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function hasControlCharacters(value: string): boolean {
  return CONTROL_CHARACTERS.test(value);
}

/** Turn arbitrary display text into a candidate slug; validation still follows. */
export function suggestSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, PROFILE_LIMITS.slugMax);
}

export function validateSlug(slug: string): string | null {
  if (!slug) return "Choose a profile URL.";
  if (slug.length < PROFILE_LIMITS.slugMin || slug.length > PROFILE_LIMITS.slugMax) {
    return `Use ${PROFILE_LIMITS.slugMin}-${PROFILE_LIMITS.slugMax} characters.`;
  }
  if (!SLUG_PATTERN.test(slug)) {
    return "Use lowercase letters, numbers, and single hyphens.";
  }
  if (RESERVED_SLUGS.has(slug)) return "That URL is reserved. Choose another.";
  return null;
}

function optionalTrimmed(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function validateHttpsUrl(value: string | undefined, field: string): string | null {
  if (value === undefined) return null;
  if (value.length > PROFILE_LIMITS.urlMax) return "Use 500 characters or fewer.";
  if (hasControlCharacters(value)) return "Remove control characters.";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return `The ${field} must start with https://.`;
    if (!url.hostname) return `Enter a valid ${field}.`;
    if (url.username || url.password) return `The ${field} cannot contain credentials.`;
    return null;
  } catch {
    return `Enter a valid ${field}.`;
  }
}

function validateEmail(value: string | undefined, required: boolean): string | null {
  if (value === undefined) return required ? "Enter an email address." : null;
  if (value.length > PROFILE_LIMITS.contactEmailMax) return "Use 254 characters or fewer.";
  if (hasControlCharacters(value)) return "Remove control characters.";
  if (!EMAIL_PATTERN.test(value)) return "Enter a valid email address.";
  return null;
}

export function validateOrganizerProfile(
  input: OrganizerProfileInput,
): ValidationResult<OrganizerProfileInput> {
  const errors: OrganizerFieldErrors = {};
  const displayName = input.displayName.trim();
  const slug = input.slug.trim().toLowerCase();
  const bio = input.bio.trim();
  const logoUrl = optionalTrimmed(input.logoUrl);
  const websiteUrl = optionalTrimmed(input.websiteUrl);
  const contactEmail = optionalTrimmed(input.contactEmail);
  const city = optionalTrimmed(input.location?.city);
  const country = optionalTrimmed(input.location?.country);

  if (displayName.length < PROFILE_LIMITS.displayNameMin || displayName.length > PROFILE_LIMITS.displayNameMax) {
    errors.displayName = `Use ${PROFILE_LIMITS.displayNameMin}-${PROFILE_LIMITS.displayNameMax} characters.`;
  } else if (hasControlCharacters(displayName)) {
    errors.displayName = "Remove control characters.";
  }

  const slugError = validateSlug(slug);
  if (slugError) errors.slug = slugError;

  if (bio.length > PROFILE_LIMITS.bioMax) {
    errors.bio = `Use ${PROFILE_LIMITS.bioMax} characters or fewer.`;
  } else if (hasControlCharacters(bio)) {
    errors.bio = "Remove control characters.";
  }

  const logoError = validateHttpsUrl(logoUrl, "logo URL");
  if (logoError) errors.logoUrl = logoError;
  const websiteError = validateHttpsUrl(websiteUrl, "website URL");
  if (websiteError) errors.websiteUrl = websiteError;
  const emailError = validateEmail(contactEmail, false);
  if (emailError) errors.contactEmail = emailError;

  if ((city && !country) || (!city && country)) {
    errors.city = "Enter both a city and a country, or leave both blank.";
    errors.country = errors.city;
  }
  for (const [key, value] of [["city", city], ["country", country]] as const) {
    if (value && (value.length < PROFILE_LIMITS.locationMin || value.length > PROFILE_LIMITS.locationMax)) {
      errors[key] = `Use ${PROFILE_LIMITS.locationMin}-${PROFILE_LIMITS.locationMax} characters.`;
    } else if (value && hasControlCharacters(value)) {
      errors[key] = "Remove control characters.";
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      displayName,
      slug,
      bio,
      logoUrl,
      websiteUrl,
      location: city && country ? { city, country } : undefined,
      contactEmail,
    },
  };
}

export function validateVerificationRequest(
  input: VerificationRequestInput,
): ValidationResult<VerificationRequestInput> {
  const errors: OrganizerFieldErrors = {};
  const legalName = input.legalName.trim();
  const businessEmail = input.businessEmail.trim().toLowerCase();
  const businessUrl = optionalTrimmed(input.businessUrl);
  const evidenceNote = input.evidenceNote.trim();

  if (legalName.length < PROFILE_LIMITS.legalNameMin || legalName.length > PROFILE_LIMITS.legalNameMax) {
    errors.legalName = `Use ${PROFILE_LIMITS.legalNameMin}-${PROFILE_LIMITS.legalNameMax} characters.`;
  } else if (hasControlCharacters(legalName)) {
    errors.legalName = "Remove control characters.";
  }
  const emailError = validateEmail(businessEmail, true);
  if (emailError) errors.businessEmail = emailError;
  const urlError = validateHttpsUrl(businessUrl, "business URL");
  if (urlError) errors.businessUrl = urlError;
  if (evidenceNote.length < PROFILE_LIMITS.evidenceMin || evidenceNote.length > PROFILE_LIMITS.evidenceMax) {
    errors.evidenceNote = `Use ${PROFILE_LIMITS.evidenceMin}-${PROFILE_LIMITS.evidenceMax} characters.`;
  } else if (hasControlCharacters(evidenceNote)) {
    errors.evidenceNote = "Remove control characters.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { legalName, businessEmail, businessUrl, evidenceNote },
  };
}

export function validateDecisionReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < PROFILE_LIMITS.reasonMin || trimmed.length > PROFILE_LIMITS.reasonMax) {
    return `Use ${PROFILE_LIMITS.reasonMin}-${PROFILE_LIMITS.reasonMax} characters.`;
  }
  if (hasControlCharacters(trimmed)) return "Remove control characters.";
  return null;
}

export function isVerifiedProfile(profile: {
  isPublished: boolean;
  verificationStatus: VerificationStatus;
}): boolean {
  return profile.isPublished === true && profile.verificationStatus === "verified";
}

export function toPublicOrganizerProfile(profile: {
  slug: string;
  displayName: string;
  bio: string;
  logoUrl?: string;
  websiteUrl?: string;
  location?: { city: string; country: string };
  contactEmail?: string;
  isPublished: boolean;
  verificationStatus: VerificationStatus;
  upcomingEvents: PublicOrganizerEvent[];
  pastEvents: PublicOrganizerEvent[];
}): PublicOrganizerProfile {
  return {
    slug: profile.slug,
    displayName: profile.displayName,
    bio: profile.bio,
    logoUrl: profile.logoUrl,
    websiteUrl: profile.websiteUrl,
    location: profile.location,
    contactEmail: profile.contactEmail,
    isVerified: isVerifiedProfile(profile),
    upcomingEvents: profile.upcomingEvents,
    pastEvents: profile.pastEvents,
  };
}
