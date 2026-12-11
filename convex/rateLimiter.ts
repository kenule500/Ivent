import { RateLimiter, MINUTE } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

export const rateLimiter = new RateLimiter(components.rateLimiter, {
  // Prevent QR code brute-forcing during event check-in
  checkInRateLimit: {
    kind: "token bucket",
    rate: 10,
    period: 1 * MINUTE,
    capacity: 10,
  },
  // Prevent event creation spam
  createEventRateLimit: {
    kind: "token bucket",
    rate: 3,
    period: 1 * MINUTE,
    capacity: 3,
  },
  generateInviteRateLimit: { kind: "fixed window", rate: 10, period: 60_000 },
 // Team invitations are owner-only and email-bound. Cap creation/resends and
 // acceptance attempts per user to bound invitation spam and token guessing.
 teamInviteCreate: { kind: "fixed window", rate: 20, period: 60 * MINUTE },
 teamInviteAccept: { kind: "fixed window", rate: 10, period: 60 * MINUTE },

  // Admin console buckets (NFR-003). Keys are the acting user id.
  // Palette search fires per keystroke after debounce; keep it generous but bounded.
  adminSearch: { kind: "token bucket", rate: 30, period: 1 * MINUTE, capacity: 30 },
  // Analytics pages issue several queries per filter change.
  analytics: { kind: "token bucket", rate: 60, period: 1 * MINUTE, capacity: 60 },
  // Exports are expensive and return up to 10,000 rows.
  adminExport: { kind: "token bucket", rate: 5, period: 1 * MINUTE, capacity: 5 },
  // Broadcast sends are batched emails; a super admin should not fire repeatedly.
  broadcast: { kind: "fixed window", rate: 2, period: 60 * MINUTE },
  // Feedback triage mutations.
  feedbackWrite: { kind: "token bucket", rate: 30, period: 1 * MINUTE, capacity: 30 },
  // Public feedback submission from a signed-in user.
  feedbackSubmit: { kind: "fixed window", rate: 5, period: 60 * MINUTE },
  // Organizer registration-question writes (BP-007, NFR-003).
  registrationQuestionWrite: {
    kind: "token bucket",
    rate: 20,
    period: 1 * MINUTE,
    capacity: 20,
  },
  // Organizer public-profile writes (BP-012, FR-012: 10/minute).
  organizerProfileWrite: { kind: "fixed window", rate: 10, period: 1 * MINUTE },
  // Verification applications (BP-012, FR-012: 3/hour).
  verificationSubmit: { kind: "fixed window", rate: 3, period: 60 * MINUTE },
  // Public registration submissions per signed-in user (BP-007, NFR-003: 10/minute).
  registerForEvent: { kind: "fixed window", rate: 10, period: 1 * MINUTE },
});