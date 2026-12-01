// @vitest-environment jsdom
import { describe, expect, test, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  useConvexQuery: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ has: () => false }),
  PricingTable: () => <div data-testid="pricing-table" />,
}));
vi.mock("@/hooks/useConvexQuery", () => ({
  useConvexQuery: mocks.useConvexQuery,
  useConvexMutation: () => ({ mutate: mocks.mutate, isLoading: false }),
}));
vi.mock("@/convex/_generated/api", () => ({
  api: {
    users: { getCurrentUser: { __apiName: "users.getCurrentUser" } },
    events: { createEvent: { __apiName: "events.createEvent" } },
    platform: { getPublicDefaults: { __apiName: "platform.getPublicDefaults" } },
  },
}));
vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));
vi.mock("@/components/ImagePicker", () => ({ default: () => null }));
vi.mock("@/components/SmartImage", () => ({
  SmartImage: ({ alt }: { alt: string }) => <img alt={alt} />,
}));
vi.mock("@/components/upgrade-modal", () => ({
  default: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div /> : null),
}));

import CreateEventPage from "@/app/(main)/create-event/page";

beforeEach(() => {
  mocks.mutate.mockReset().mockResolvedValue("event_1");
  mocks.useConvexQuery.mockReset().mockImplementation((query: { __apiName: string }) => {
    if (query.__apiName === "platform.getPublicDefaults") {
      return { data: { defaultCurrency: "EUR", defaultCountry: "Germany" }, isLoading: false };
    }
    return { data: { freeEventsCreated: 0 }, isLoading: false };
  });
});

describe("T2.1: the paid price fields use the platform currency", () => {
  test("a paid event preselects the platform default and previews it", async () => {
    const user = userEvent.setup();
    render(<CreateEventPage />);

    await user.click(screen.getByRole("radio", { name: /paid/i }));

    await user.click(document.getElementById("currency") as HTMLElement);
    const euro = await screen.findByRole("option", { name: /EUR — Euro/ });
    expect(euro).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{Escape}");
    await user.type(document.getElementById("ticketPrice") as HTMLInputElement, "12.50");

    expect(await screen.findByText(/€\s?12\.50/)).toBeInTheDocument();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  test("country, region, and city options follow the selection", async () => {
    const user = userEvent.setup();
    render(<CreateEventPage />);

    await screen.findByText("Select country", undefined, { timeout: 5000 });

    await user.click(document.getElementById("country") as HTMLElement);
    await user.click(await screen.findByRole("option", { name: "Germany" }));

    await user.click(document.getElementById("state") as HTMLElement);
    await user.click(await screen.findByRole("option", { name: "Berlin" }));

    const cityOptions = Array.from(
      document.querySelectorAll<HTMLOptionElement>("#create-event-cities option")
    ).map((option) => option.value);
    expect(cityOptions).toContain("Berlin");

    expect(screen.getByPlaceholderText("City")).toHaveValue("");
  });
});
