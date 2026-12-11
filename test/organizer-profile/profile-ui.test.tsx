// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";

const mocks = vi.hoisted(() => ({
  useConvexQuery: vi.fn(),
  mutate: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
  revoke: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ slug: "lagos-tech-collective" }),
  usePathname: () => "/organizer/profile",
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/hooks/useConvexQuery", () => ({
  useConvexQuery: mocks.useConvexQuery,
}));

vi.mock("convex/react", () => ({
  useMutation: (reference: { __apiName?: string }) => {
    if (reference?.__apiName === "organizerVerification.approve") return mocks.approve;
    if (reference?.__apiName === "organizerVerification.reject") return mocks.reject;
    if (reference?.__apiName === "organizerVerification.revoke") return mocks.revoke;
    return mocks.mutate;
  },
}));

vi.mock("@/convex/_generated/api", () => ({
  api: {
    organizerProfiles: {
      getMine: { __apiName: "organizerProfiles.getMine" },
      getPublicBySlug: { __apiName: "organizerProfiles.getPublicBySlug" },
      upsert: { __apiName: "organizerProfiles.upsert" },
      setPublished: { __apiName: "organizerProfiles.setPublished" },
    },
    organizerVerification: {
      getMine: { __apiName: "organizerVerification.getMine" },
      submit: { __apiName: "organizerVerification.submit" },
      listForAdmin: { __apiName: "organizerVerification.listForAdmin" },
      approve: { __apiName: "organizerVerification.approve" },
      reject: { __apiName: "organizerVerification.reject" },
      revoke: { __apiName: "organizerVerification.revoke" },
    },
    events: { getEventBySlug: { __apiName: "events.getEventBySlug" } },
    users: { getCurrentUser: { __apiName: "users.getCurrentUser" } },
    registrations: { checkRegistration: { __apiName: "registrations.checkRegistration" } },
  },
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

// Stand-in for next/image: jsdom renders no optimised image and the badge's alt
// text is what these tests assert, so a plain element keeps the DOM inspectable.
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ user: null, isSignedIn: false }),
}));

import OrganizerProfilePage from "@/app/(main)/organizer/profile/page";
import PublicOrganizerPage from "@/app/(public)/organizers/[slug]/page";
import AdminVerificationsPage from "@/app/admin/verifications/page";
import { VerifiedBadge } from "@/components/organizers/VerifiedBadge";
import { OrganizerProfileForm } from "@/components/organizers/OrganizerProfileForm";
import { VerificationQueue } from "@/components/organizers/VerificationQueue";
import type { VerificationQueueItem } from "@/components/organizers/VerificationQueue";
import { OrganizerProfileView } from "@/components/organizers/OrganizerProfileView";
import type { PublicOrganizerProfile } from "@/lib/organizerProfile";

const NOW = Date.now();

function savedProfile(overrides: Record<string, unknown> = {}) {
  return {
    _id: "profile_1",
    _creationTime: NOW,
    userId: "user_1",
    displayName: "Lagos Tech Collective",
    slug: "lagos-tech-collective",
    bio: "We run monthly meetups for engineers in Lagos.",
    logoUrl: undefined,
    websiteUrl: "https://lagostech.example.com",
    location: { city: "Lagos", country: "Nigeria" },
    contactEmail: "hello@lagostech.example.com",
    isPublished: true,
    publishedAt: NOW,
    verificationStatus: "verified",
    verifiedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function publicProfile(overrides: Partial<PublicOrganizerProfile> = {}): PublicOrganizerProfile {
  return {
    slug: "lagos-tech-collective",
    displayName: "Lagos Tech Collective",
    bio: "We run monthly meetups for engineers in Lagos.",
    logoUrl: undefined,
    websiteUrl: "https://lagostech.example.com",
    location: { city: "Lagos", country: "Nigeria" },
    contactEmail: "hello@lagostech.example.com",
    isVerified: true,
    upcomingEvents: [
      {
        title: "Lagos Summit 2026",
        slug: "lagos-summit-2026",
        startDate: NOW + 86_400_000,
        endDate: NOW + 90_000_000,
        timezone: "Africa/Lagos",
        category: "tech",
        city: "Lagos",
        country: "Nigeria",
      },
    ],
    pastEvents: [
      {
        title: "Lagos Summit 2025",
        slug: "lagos-summit-2025",
        startDate: NOW - 86_400_000 * 300,
        endDate: NOW - 86_400_000 * 300 + 3_600_000,
        timezone: "Africa/Lagos",
        category: "tech",
      },
    ],
    ...overrides,
  };
}

function queueItem(overrides: Record<string, unknown> = {}): VerificationQueueItem {
  return {
    // The queue only ever compares ids, so a cast keeps the fixture readable
    // without inventing a Convex-generated server id.
    requestId: "request_1" as VerificationQueueItem["requestId"],
    legalName: "Lagos Tech Ltd",
    businessEmail: "billing@lagostech.example.com",
    businessUrl: "https://lagostech.example.com",
    evidenceNote: "CAC registration RC-123456, verifiable on the CAC public portal.",
    status: "pending",
    submittedAt: NOW,
    profile: {
      profileId: "profile_1" as VerificationQueueItem["profile"]["profileId"],
      displayName: "Lagos Tech Collective",
      slug: "lagos-tech-collective",
      isPublished: true,
      verificationStatus: "pending",
    },
    ...overrides,
  };
}

/** Route the mocked Convex hook by API name so one helper fits every page. */
function stubQuery(results: Record<string, unknown>) {
  mocks.useConvexQuery.mockImplementation((reference: { __apiName?: string }) => ({
    data: reference?.__apiName ? results[reference.__apiName] : undefined,
    isLoading: false,
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.mutate.mockResolvedValue(undefined);
  mocks.approve.mockResolvedValue(undefined);
  mocks.reject.mockResolvedValue(undefined);
  mocks.revoke.mockResolvedValue(undefined);
  stubQuery({});
});

describe("AC-001/TEST-101: the organizer profile editor", () => {
  test("AC-001 TEST-101-01: the editor hydrates saved values and a valid save calls upsert", async () => {
    stubQuery({ "organizerProfiles.getMine": savedProfile() });
    const user = userEvent.setup();
    render(<OrganizerProfilePage />);

    expect(screen.getByLabelText("Display name")).toHaveValue("Lagos Tech Collective");
    expect(screen.getByLabelText("Profile URL")).toHaveValue("lagos-tech-collective");
    expect(screen.getByLabelText("Bio")).toHaveValue("We run monthly meetups for engineers in Lagos.");
    expect(screen.getByLabelText("Public contact email")).toHaveValue("hello@lagostech.example.com");

    const displayName = screen.getByLabelText("Display name");
    await user.clear(displayName);
    await user.type(displayName, "Lagos Tech Guild");
    await user.click(screen.getByRole("button", { name: "Save profile" }));

    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    expect(mocks.mutate.mock.calls[0][0]).toMatchObject({
      displayName: "Lagos Tech Guild",
      slug: "lagos-tech-collective",
      location: { city: "Lagos", country: "Nigeria" },
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Organizer profile saved.");
  });

  test("AC-001 TEST-101-02: a first-time organizer gets an empty editor and no publish action", async () => {
    stubQuery({ "organizerProfiles.getMine": null });
    render(<OrganizerProfilePage />);

    expect(screen.getByLabelText("Display name")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Publish profile" })).toBeDisabled();
    expect(screen.getByText("Save your profile first, then publish it.")).toBeInTheDocument();
  });

  test("AC-001 TEST-101-03: a published profile locks the slug and links the public page", async () => {
    stubQuery({ "organizerProfiles.getMine": savedProfile() });
    render(<OrganizerProfilePage />);

    expect(screen.getByLabelText("Profile URL")).toBeDisabled();
    expect(
      screen.getByText("Your URL is permanent because the profile has been published."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View public profile/ })).toHaveAttribute(
      "href",
      "/organizers/lagos-tech-collective",
    );
  });
});

describe("AC-003/TEST-102: field-level validation in the editor", () => {
  test("AC-003 TEST-102-04: an invalid form is announced, linked from the field, and never submitted", async () => {
    stubQuery({ "organizerProfiles.getMine": savedProfile() });
    const user = userEvent.setup();
    render(<OrganizerProfilePage />);

    const website = screen.getByLabelText("Website");
    await user.clear(website);
    await user.type(website, "http://insecure.example.com");
    await user.click(screen.getByRole("button", { name: "Save profile" }));

    const alert = await screen.findByText("The website URL must start with https://.");
    expect(alert).toHaveAttribute("id", "profile-website-error");
    expect(website).toHaveAttribute("aria-invalid", "true");
    expect(website).toHaveAttribute("aria-describedby", "profile-website-error");
    expect(screen.getByText("Fix the highlighted fields before saving.")).toBeInTheDocument();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  test("AC-003 TEST-102-05: a partially filled location blocks the save", async () => {
    stubQuery({ "organizerProfiles.getMine": savedProfile() });
    const user = userEvent.setup();
    render(<OrganizerProfilePage />);

    await user.clear(screen.getByLabelText("Country"));
    await user.click(screen.getByRole("button", { name: "Save profile" }));

    const locationErrors = screen
      .getAllByText("Enter both a city and a country, or leave both blank.")
      .filter((element) => element.getAttribute("role") === "alert");
    expect(locationErrors.length).toBeGreaterThan(0);
    expect(screen.getByLabelText("City")).toHaveAttribute("aria-invalid", "true");
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  test("AC-003 TEST-102-06: a server-side rejection surfaces as an error and keeps the input", async () => {
    stubQuery({ "organizerProfiles.getMine": savedProfile() });
    mocks.mutate.mockRejectedValueOnce(new Error("That profile URL is already taken."));
    const user = userEvent.setup();
    render(<OrganizerProfilePage />);

    await user.click(screen.getByRole("button", { name: "Save profile" }));

    expect(await screen.findByText("That profile URL is already taken.")).toBeInTheDocument();
    expect(mocks.toastError).toHaveBeenCalledWith("That profile URL is already taken.");
    expect(screen.getByLabelText("Display name")).toHaveValue("Lagos Tech Collective");
  });
});

describe("AC-006/TEST-103: the public organizer profile page", () => {
  test("AC-006 TEST-103-07: identity, links, contact email, and both event lists render", async () => {
    stubQuery({ "organizerProfiles.getPublicBySlug": publicProfile() });
    render(<PublicOrganizerPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Lagos Tech Collective" }),
    ).toBeInTheDocument();
    expect(screen.getByText("We run monthly meetups for engineers in Lagos.")).toBeInTheDocument();
    expect(screen.getByText("Lagos, Nigeria", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Website/ })).toHaveAttribute(
      "href",
      "https://lagostech.example.com",
    );
    expect(screen.getByRole("link", { name: /hello@lagostech.example.com/ })).toHaveAttribute(
      "href",
      "mailto:hello@lagostech.example.com",
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Upcoming events" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Lagos Summit 2026/ })).toHaveAttribute(
      "href",
      "/events/lagos-summit-2026",
    );
    expect(screen.getByRole("link", { name: /Lagos Summit 2025/ })).toHaveAttribute(
      "href",
      "/events/lagos-summit-2025",
    );
  });

  test("AC-006 TEST-103-08: optional fields are omitted and empty lists show honest empty states", async () => {
    stubQuery({
      "organizerProfiles.getPublicBySlug": publicProfile({
        bio: "",
        websiteUrl: undefined,
        contactEmail: undefined,
        logoUrl: undefined,
        location: undefined,
        upcomingEvents: [],
        pastEvents: [],
        isVerified: false,
      }),
    });
    render(<PublicOrganizerPage />);

    expect(screen.queryByRole("link", { name: /Website/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /mailto:/ })).not.toBeInTheDocument();
    expect(
      screen.getByText("This organizer has no upcoming events right now."),
    ).toBeInTheDocument();
    expect(screen.getByText("No past events to show yet.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Verified organizer")).not.toBeInTheDocument();
  });

  test("AC-006 TEST-103-09: a profile with no public email never renders the account email", async () => {
    stubQuery({
      "organizerProfiles.getPublicBySlug": publicProfile({ contactEmail: undefined }),
    });
    render(<PublicOrganizerPage />);

    expect(screen.queryByText(/test@example.com/)).not.toBeInTheDocument();
  });
});

describe("AC-007/TEST-104: a missing public profile is not found", () => {
  test("AC-007 TEST-104-10: an unknown or unpublished slug triggers not-found", async () => {
    stubQuery({ "organizerProfiles.getPublicBySlug": null });

    expect(() => render(<PublicOrganizerPage />)).toThrow(/NEXT_NOT_FOUND/);
  });

  test("AC-007 TEST-104-11: a loading profile shows a busy placeholder, not an empty profile", async () => {
    mocks.useConvexQuery.mockReturnValue({ data: undefined, isLoading: true });
    render(<PublicOrganizerPage />);

    expect(screen.getByRole("status", { name: "Loading organizer profile" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });
});

describe("AC-008/TEST-105: the event page organizer link", () => {
  test("AC-008 TEST-105-12: a published verified organizer is linked and badged on the event page", async () => {
    const eventModule = await import("@/app/(public)/events/[slug]/page");
    vi.mocked(await import("next/navigation")).useParams = (() => ({ slug: "lagos-summit-2026" })) as never;

    stubQuery({
      "events.getEventBySlug": {
        ...eventRecord(),
        organizerName: "Lagos Tech Collective",
        organizerProfile: {
          slug: "lagos-tech-collective",
          displayName: "Lagos Tech Collective",
          isVerified: true,
        },
      },
    });

    render(<eventModule.default />);

    expect(
      screen.getByRole("link", { name: "Lagos Tech Collective" }),
    ).toHaveAttribute("href", "/organizers/lagos-tech-collective");
    expect(screen.getByLabelText("Verified organizer")).toBeInTheDocument();
  });

  test("AC-008 TEST-105-13: an organizer without a published profile renders as plain text", async () => {
    const eventModule = await import("@/app/(public)/events/[slug]/page");
    stubQuery({
      "events.getEventBySlug": {
        ...eventRecord(),
        organizerName: "Unlinked Organizer",
        organizerProfile: null,
      },
    });

    render(<eventModule.default />);

    expect(screen.queryByRole("link", { name: "Unlinked Organizer" })).not.toBeInTheDocument();
    expect(screen.getByText("Unlinked Organizer")).toBeInTheDocument();
    expect(screen.queryByLabelText("Verified organizer")).not.toBeInTheDocument();
  });

  test("AC-008 TEST-105-14: a published but unverified organizer is linked without a badge", async () => {
    const eventModule = await import("@/app/(public)/events/[slug]/page");
    stubQuery({
      "events.getEventBySlug": {
        ...eventRecord(),
        organizerName: "Lagos Tech Collective",
        organizerProfile: {
          slug: "lagos-tech-collective",
          displayName: "Lagos Tech Collective",
          isVerified: false,
        },
      },
    });

    render(<eventModule.default />);

    expect(
      screen.getByRole("link", { name: "Lagos Tech Collective" }),
    ).toHaveAttribute("href", "/organizers/lagos-tech-collective");
    expect(screen.queryByLabelText("Verified organizer")).not.toBeInTheDocument();
  });
});

describe("AC-009/TEST-106: the badge appears only for published, verified organizers", () => {
  test("AC-009 TEST-106-15: an eligible public profile shows a labelled badge", async () => {
    stubQuery({ "organizerProfiles.getPublicBySlug": publicProfile({ isVerified: true }) });
    render(<PublicOrganizerPage />);

    expect(screen.getByLabelText("Verified organizer")).toBeInTheDocument();
    expect(screen.getByText("Verified organizer")).toBeInTheDocument();
  });

  test("AC-009 TEST-106-16: an ineligible public profile shows no badge", async () => {
    stubQuery({ "organizerProfiles.getPublicBySlug": publicProfile({ isVerified: false }) });
    render(<PublicOrganizerPage />);

    expect(screen.queryByLabelText("Verified organizer")).not.toBeInTheDocument();
  });
});

describe("AC-013/TEST-107: the admin verification queue", () => {
  test("AC-013 TEST-107-17: the queue shows the private review details", async () => {
    stubQuery({ "organizerVerification.listForAdmin": [queueItem()] });
    render(<AdminVerificationsPage />);

    expect(screen.getByRole("heading", { level: 1, name: /Organizer verification/ })).toBeInTheDocument();
    expect(screen.getByText("Lagos Tech Collective")).toBeInTheDocument();
    expect(screen.getByText("/organizers/lagos-tech-collective · submitted", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Lagos Tech Ltd")).toBeInTheDocument();
    expect(screen.getByText("billing@lagostech.example.com")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /lagostech.example.com/ })).toHaveAttribute(
      "href",
      "https://lagostech.example.com",
    );
    expect(screen.getByText(/RC-123456/)).toBeInTheDocument();
  });

  test("AC-013 TEST-107-18: the queue filter switches between pending and approved views", async () => {
    stubQuery({ "organizerVerification.listForAdmin": [queueItem()] });
    const user = userEvent.setup();
    render(<AdminVerificationsPage />);

    const pending = screen.getByRole("button", { name: "Pending" });
    const approved = screen.getByRole("button", { name: "Approved" });
    expect(pending).toHaveAttribute("aria-pressed", "true");

    await user.click(approved);
    expect(approved).toHaveAttribute("aria-pressed", "true");
    expect(pending).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Approved organizers")).toBeInTheDocument();
  });

  test("AC-013 TEST-107-19: an empty queue states there is nothing to review", async () => {
    stubQuery({ "organizerVerification.listForAdmin": [] });
    render(<AdminVerificationsPage />);

    expect(screen.getByText("No requests in this view.")).toBeInTheDocument();
  });
});

describe("AC-014/TEST-108: approving a request", () => {
  test("AC-014 TEST-108-20: approve calls the approval mutation for that request", async () => {
    stubQuery({ "organizerVerification.listForAdmin": [queueItem()] });
    const user = userEvent.setup();
    render(<AdminVerificationsPage />);

    await user.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() =>
      expect(mocks.approve).toHaveBeenCalledWith({ requestId: "request_1" }),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Organizer approved.");
  });

  test("AC-014 TEST-108-21: approval does not require a rejection reason", async () => {
    stubQuery({ "organizerVerification.listForAdmin": [queueItem()] });
    const user = userEvent.setup();
    render(<AdminVerificationsPage />);

    await user.click(screen.getByRole("button", { name: "Approve" }));

    expect(mocks.reject).not.toHaveBeenCalled();
    expect(screen.queryByText("Use 3-500 characters.")).not.toBeInTheDocument();
  });
});

describe("AC-015/TEST-109: rejecting a request requires a reason", () => {
  test("AC-015 TEST-109-22: rejecting without a reason is blocked and announced", async () => {
    stubQuery({ "organizerVerification.listForAdmin": [queueItem()] });
    const user = userEvent.setup();
    render(<AdminVerificationsPage />);

    await user.click(screen.getByRole("button", { name: "Reject" }));

    expect(await screen.findByText("Use 3-500 characters.")).toBeInTheDocument();
    expect(screen.getByLabelText("Reason if rejecting")).toHaveAttribute("aria-invalid", "true");
    expect(mocks.reject).not.toHaveBeenCalled();
  });

  test("AC-015 TEST-109-23: rejecting with a reason sends the trimmed value", async () => {
    stubQuery({ "organizerVerification.listForAdmin": [queueItem()] });
    const user = userEvent.setup();
    render(<AdminVerificationsPage />);

    await user.type(
      screen.getByLabelText("Reason if rejecting"),
      "  The business email domain does not match the website.  ",
    );
    await user.click(screen.getByRole("button", { name: "Reject" }));

    await waitFor(() =>
      expect(mocks.reject).toHaveBeenCalledWith({
        requestId: "request_1",
        reason: "The business email domain does not match the website.",
      }),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Request rejected.");
  });

  test("AC-015 TEST-109-24: a decided request keeps its reason visible and offers no decision buttons", async () => {
    stubQuery({
      "organizerVerification.listForAdmin": [
        queueItem({
          status: "rejected",
          reviewedAt: NOW,
          decisionReason: "Evidence could not be confirmed with the registry.",
          profile: {
            profileId: "profile_1",
            displayName: "Lagos Tech Collective",
            slug: "lagos-tech-collective",
            isPublished: true,
            verificationStatus: "rejected",
          },
        }),
      ],
    });
    render(<AdminVerificationsPage />);

    expect(
      screen.getByText("Evidence could not be confirmed with the registry."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument();
  });
});

describe("AC-016/TEST-110: revoking verification", () => {
  test("AC-016 TEST-110-25: revoking requires a reason and calls the revoke mutation", async () => {
    stubQuery({
      "organizerVerification.listForAdmin": [
        queueItem({
          status: "approved",
          reviewedAt: NOW,
          profile: {
            profileId: "profile_1",
            displayName: "Lagos Tech Collective",
            slug: "lagos-tech-collective",
            isPublished: true,
            verificationStatus: "verified",
          },
        }),
      ],
    });
    const user = userEvent.setup();
    render(<AdminVerificationsPage />);

    expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Revoke verification" }));
    expect(await screen.findByText("Use 3-500 characters.")).toBeInTheDocument();
    expect(mocks.revoke).not.toHaveBeenCalled();

    await user.type(
      screen.getByLabelText("Reason for revoking verification"),
      "Repeated misrepresentation in event listings.",
    );
    await user.click(screen.getByRole("button", { name: "Revoke verification" }));

    await waitFor(() =>
      expect(mocks.revoke).toHaveBeenCalledWith({
        profileId: "profile_1",
        reason: "Repeated misrepresentation in event listings.",
      }),
    );
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Verification revoked.");
  });

  test("AC-016 TEST-110-26: a failed revoke surfaces the server message and clears busy state", async () => {
    stubQuery({
      "organizerVerification.listForAdmin": [
        queueItem({
          status: "approved",
          profile: {
            profileId: "profile_1",
            displayName: "Lagos Tech Collective",
            slug: "lagos-tech-collective",
            isPublished: false,
            verificationStatus: "verified",
          },
        }),
      ],
    });
    mocks.revoke.mockRejectedValueOnce(new Error("Profile is not currently verified."));
    const user = userEvent.setup();
    render(<AdminVerificationsPage />);

    await user.type(screen.getByLabelText("Reason for revoking verification"), "Stale record cleanup.");
    await user.click(screen.getByRole("button", { name: "Revoke verification" }));

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("Profile is not currently verified."),
    );
    expect(screen.getByRole("button", { name: "Revoke verification" })).toBeEnabled();
  });
});

describe("AC-018/TEST-111: accessible names and keyboard targets", () => {
  test("AC-018 TEST-111-27: the verified badge exposes both a name and visible text", () => {
    render(<VerifiedBadge />);

    const badge = screen.getByRole("img", { name: "Verified organizer" });
    expect(badge).toHaveTextContent("Verified organizer");
  });

  test("AC-018 TEST-111-28: the profile editor, public page, and queue pass an axe sweep", async () => {
    const results = [
      ...(await axeViolations(<OrganizerProfileForm slugLocked={false} />)),
      ...(await axeViolations(<OrganizerProfileView profile={publicProfile()} />)),
      ...(await axeViolations(
        <VerificationQueue
          items={[queueItem()]}
          busyId={null}
          onApprove={vi.fn()}
          onReject={vi.fn()}
          onRevoke={vi.fn()}
        />,
      )),
    ];

    expect(results).toEqual([]);
  });

  test("AC-018 TEST-111-29: every form control has a programmatic label", async () => {
    stubQuery({ "organizerProfiles.getMine": savedProfile() });
    render(<OrganizerProfilePage />);

    for (const label of [
      "Display name",
      "Profile URL",
      "Bio",
      "Logo URL",
      "Website",
      "City",
      "Country",
      "Public contact email",
    ]) {
      expect(screen.getByLabelText(label), label).toBeInTheDocument();
    }
  });
});

async function axeViolations(ui: React.ReactElement) {
  const { container, unmount } = render(ui);
  const results = await axe.run(container, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    rules: { "color-contrast": { enabled: false } },
  });
  unmount();
  return results.violations.map((violation) => `${violation.id}: ${violation.help}`);
}

function eventRecord() {
  return {
    _id: "event_1",
    _creationTime: NOW,
    title: "Lagos Summit 2026",
    description: "A community conference for engineers in Lagos.",
    slug: "lagos-summit-2026",
    organizerId: "user_1",
    organizerName: "Lagos Tech Collective",
    category: "tech",
    startDate: NOW + 86_400_000,
    endDate: NOW + 90_000_000,
    timezone: "Africa/Lagos",
    locationType: "physical",
    city: "Lagos",
    state: "Lagos",
    country: "Nigeria",
    capacity: 100,
    ticketType: "free",
    registrationCount: 0,
    currency: "NGN",
    registrationQuestions: [],
    sponsors: [],
    createdAt: NOW,
    updatedAt: NOW,
  };
}