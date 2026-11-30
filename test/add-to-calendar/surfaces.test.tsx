// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  registrations: [] as unknown[],
  register: vi.fn().mockResolvedValue(undefined),
  announce: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  push: vi.fn(),
}));

vi.mock("@/hooks/useConvexQuery", () => ({
  useConvexQuery: () => ({ data: mocks.registrations, isLoading: false }),
}));
vi.mock("convex/react", () => ({
  useMutation: () =>
    Object.assign(mocks.register, {
      withOptimisticUpdate: () => mocks.register,
    }),
}));
vi.mock("@/convex/_generated/api", () => ({
  api: {
    registrations: {
      getMyRegistrations: "registrations.getMyRegistrations",
      setEmailPreference: "registrations.setEmailPreference",
      cancelRegistration: "registrations.cancelRegistration",
      registerForEvent: "registrations.registerForEvent",
    },
  },
}));
vi.mock("@/components/a11y/live-region", () => ({ useAnnounce: () => mocks.announce }));
vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({
    user: { fullName: "Ada Obi", primaryEmailAddress: { emailAddress: "ada@example.com" } },
  }),
}));

import MyTicketsPage from "@/app/(main)/my-tickets/page";
import RegisterModal from "@/app/(public)/events/[slug]/_components/register-modal";

const event = {
  _id: "evt_1" as never,
  _creationTime: 0,
  slug: "lagos-tech-summit",
  title: "Lagos Tech Summit, 2026",
  description: "A day of talks.",
  startDate: Date.UTC(2030, 5, 1, 8, 0, 0),
  endDate: Date.UTC(2030, 5, 1, 11, 30, 0),
  timezone: "Africa/Lagos",
  locationType: "physical" as const,
  venue: "Landmark Centre",
  city: "Lagos",
  country: "Nigeria",
  category: "tech",
  ticketType: "free",
  capacity: 100,
  registrationCount: 1,
  organizerName: "Ivent",
};

function registration(overrides: Record<string, unknown> = {}) {
  return {
    _id: "reg_1",
    _creationTime: 0,
    status: "confirmed",
    qrCode: "qr-1",
    emailOptOut: false,
    event,
    ...overrides,
  };
}

beforeEach(() => {
  mocks.registrations = [];
  mocks.register.mockClear();
  mocks.announce.mockClear();
});

describe("AC-004: ticket cards offer the calendar actions", () => {
  test("TEST-007 AC-004: an upcoming confirmed ticket shows exactly one action group", () => {
    mocks.registrations = [registration()];
    render(<MyTicketsPage />);

    const downloads = screen.getAllByRole("link", {
      name: /download .* calendar file/i,
    });
    expect(downloads).toHaveLength(1);
    expect(downloads[0]).toHaveAttribute(
      "href",
      "/api/events/lagos-tech-summit/calendar.ics"
    );
  });

  test("TEST-007 AC-004/AC-009: a cancelled ticket shows no calendar actions", () => {
    mocks.registrations = [registration({ status: "cancelled" })];
    render(<MyTicketsPage />);

    expect(
      screen.queryByRole("link", { name: /download .* calendar file/i })
    ).toBeNull();
  });
});

describe("AC-007: the registration success view offers the same actions", () => {
  test("TEST-007 AC-007: after registering, the success view links the calendar", async () => {
    const user = userEvent.setup();
    render(<RegisterModal event={event} isOpen onClose={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: /^register$/i }));

    const download = await screen.findByRole("link", {
      name: /download .* calendar file/i,
    });
    expect(download).toHaveAttribute(
      "href",
      "/api/events/lagos-tech-summit/calendar.ics"
    );
    expect(
      screen.getByRole("link", { name: /add .* to google calendar/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /add .* to outlook/i })
    ).toBeInTheDocument();
  });
});
