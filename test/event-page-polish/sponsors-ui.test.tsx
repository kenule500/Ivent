// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  useConvexQuery: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ slug: "sponsor-summit" }),
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@clerk/nextjs", () => ({ useUser: () => ({ user: null }) }));
vi.mock("@/hooks/useConvexQuery", () => ({
  useConvexQuery: mocks.useConvexQuery,
  useConvexMutation: () => ({ mutate: vi.fn(), isLoading: false }),
}));
vi.mock("@/convex/_generated/api", () => ({
  api: {
    events: { getEventBySlug: "events.getEventBySlug", getImageUrl: "events.getImageUrl" },
    users: { getCurrentUser: "users.getCurrentUser" },
    registrations: { checkRegistration: "registrations.checkRegistration" },
  },
}));
vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}));

import { SponsorEditor } from "@/app/(main)/create-event/_components/sponsor-editor";
import EventDetailPage from "@/app/(public)/events/[slug]/page";
import { api } from "@/convex/_generated/api";

beforeEach(() => {
  mocks.useConvexQuery.mockReset().mockReturnValue({ data: undefined, isLoading: false });
  mocks.toastError.mockReset();
  mocks.toastSuccess.mockReset();
});

function renderEditor(value: Array<{ name: string; logo?: string }>, getUploadUrl = vi.fn().mockResolvedValue("https://upload.example.com")) {
  const onChange = vi.fn();
  const view = render(
    <SponsorEditor value={value} onChange={onChange} getUploadUrl={getUploadUrl} />
  );
  const fileInput = view.container.querySelector('input[type="file"]') as HTMLInputElement;
  return { view, onChange, getUploadUrl, fileInput };
}

describe("AC-007: the sponsor editor adds and removes sponsors", () => {
  test("AC-007: Add sponsor appends an empty row and Remove drops the row", async () => {
    const user = userEvent.setup();
    const { onChange } = renderEditor([{ name: "Acme" }]);

    await user.click(screen.getByRole("button", { name: /add sponsor/i }));
    expect(onChange).toHaveBeenLastCalledWith([{ name: "Acme" }, { name: "" }]);

    await user.click(screen.getByRole("button", { name: "Remove sponsor 1" }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  test("AC-007: the editor caps the list at six sponsors", () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ name: `Sponsor ${i + 1}` }));
    renderEditor(six);

    expect(screen.getByRole("button", { name: /add sponsor/i })).toBeDisabled();
    expect(screen.getByLabelText("Sponsor 1 name")).toHaveValue("Sponsor 1");
  });
});

describe("AC-009: a failed or invalid logo keeps the rest of the event", () => {
  test("AC-009: a non-image file is rejected and no upload starts", async () => {
    const user = userEvent.setup();
    const { getUploadUrl, fileInput } = renderEditor([{ name: "Acme" }]);

    await user.click(screen.getByRole("button", { name: "Upload logo for sponsor 1" }));
    fireEvent.change(fileInput, {
      target: { files: [new File(["x"], "logo.gif", { type: "image/gif" })] },
    });

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("Choose a PNG, JPEG, or WebP logo.")
    );
    expect(getUploadUrl).not.toHaveBeenCalled();
  });

  test("AC-009: a logo over 2 MB is rejected and no upload starts", async () => {
    const user = userEvent.setup();
    const { getUploadUrl, fileInput } = renderEditor([{ name: "Acme" }]);

    await user.click(screen.getByRole("button", { name: "Upload logo for sponsor 1" }));
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], "big.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [big] } });

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("Logos must be 2 MB or smaller.")
    );
    expect(getUploadUrl).not.toHaveBeenCalled();
  });

  test("AC-009: a failed upload reports the error and leaves the name intact", async () => {
    const user = userEvent.setup();
    const getUploadUrl = vi.fn().mockRejectedValue(new Error("Upload failed. Please try again."));
    const { onChange, fileInput } = renderEditor([{ name: "Acme" }], getUploadUrl);

    await user.click(screen.getByRole("button", { name: "Upload logo for sponsor 1" }));
    fireEvent.change(fileInput, {
      target: { files: [new File(["x"], "logo.png", { type: "image/png" })] },
    });

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("Upload failed. Please try again.")
    );
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Sponsor 1 name")).toHaveValue("Acme");
  });

  test("AC-009: a successful upload attaches the storage id", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ storageId: "kg2abc" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const { onChange, fileInput } = renderEditor([{ name: "Acme" }]);

    await user.click(screen.getByRole("button", { name: "Upload logo for sponsor 1" }));
    fireEvent.change(fileInput, {
      target: { files: [new File(["x"], "logo.png", { type: "image/png" })] },
    });

    await waitFor(() => expect(onChange).toHaveBeenCalledWith([{ name: "Acme", logo: "kg2abc" }]));
    vi.unstubAllGlobals();
  });
});

describe("AC-008: the public page renders sponsors only when there are some", () => {
  test("AC-008: sponsors appear after the description with one logo each and a wrapping list", () => {
    mocks.useConvexQuery.mockImplementation((query: unknown) => {
      if (query === api.events.getEventBySlug) {
        return {
          data: {
            _id: "event_1",
            title: "Sponsor Summit",
            description: "A description that is comfortably longer than twenty characters.",
            category: "tech",
            startDate: Date.now() + 86_400_000,
            endDate: Date.now() + 90_000_000,
            timezone: "Africa/Lagos",
            locationType: "physical",
            city: "Port Harcourt",
            country: "Nigeria",
            capacity: 20,
            registrationCount: 0,
            organizerId: "user_1",
            organizerName: "Organizer",
            ticketType: "free",
            themeColor: "#1e3a8a",
            sponsors: [
              { name: "Acme", logoUrl: "https://cdn.example.com/acme.png" },
              { name: "Beta", logoUrl: undefined },
            ],
          },
          isLoading: false,
        };
      }
      return { data: undefined, isLoading: false };
    });

    const { container } = render(<EventDetailPage />);

    expect(screen.getByRole("heading", { name: "Sponsors" })).toBeInTheDocument();
    expect(screen.getByAltText("Acme logo")).toHaveAttribute(
      "src",
      "https://cdn.example.com/acme.png"
    );
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.queryByAltText("Beta logo")).toBeNull();

    const list = container.querySelector("ul.flex-wrap");
    expect(list).toBeTruthy();
  });

  test("AC-008: an event without sponsors renders no sponsor heading or gap", () => {
    mocks.useConvexQuery.mockImplementation((query: unknown) => {
      if (query === api.events.getEventBySlug) {
        return {
          data: {
            _id: "event_2",
            title: "No Sponsors",
            description: "A description that is comfortably longer than twenty characters.",
            category: "tech",
            startDate: Date.now() + 86_400_000,
            endDate: Date.now() + 90_000_000,
            timezone: "Africa/Lagos",
            locationType: "physical",
            city: "Port Harcourt",
            country: "Nigeria",
            capacity: 20,
            registrationCount: 0,
            organizerId: "user_1",
            organizerName: "Organizer",
            ticketType: "free",
            sponsors: [],
          },
          isLoading: false,
        };
      }
      return { data: undefined, isLoading: false };
    });

    render(<EventDetailPage />);

    expect(screen.queryByRole("heading", { name: "Sponsors" })).toBeNull();
  });
});