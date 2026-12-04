// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { LiveRegionProvider } from "@/components/a11y/live-region";

const mocks = vi.hoisted(() => ({
  register: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("convex/react", () => ({
  useMutation: () => {
    const mutation = mocks.register;
    (
      mutation as unknown as {
        withOptimisticUpdate: () => unknown;
      }
    ).withOptimisticUpdate = () => mutation;
    return mutation;
  },
}));
vi.mock("@/convex/_generated/api", () => ({
  api: {
    registrations: {
      registerForEvent: { __apiName: "registrations.registerForEvent" },
      getMyRegistrations: { __apiName: "registrations.getMyRegistrations" },
    },
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({
    user: {
      fullName: "Ada Lovelace",
      primaryEmailAddress: { emailAddress: "ada@example.com" },
    },
  }),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: mocks.toastError },
}));

import RegisterModal from "@/app/(public)/events/[slug]/_components/register-modal";
import {
  answerErrorId,
  answerFieldId,
  answerHelpId,
  MAX_LONG_ANSWER_LENGTH,
  MAX_SHORT_ANSWER_LENGTH,
} from "@/lib/registrationQuestions";

const baseEvent = {
  _id: "event_1" as never,
  title: "Lagos Tech Summit",
  ticketType: "free",
};

function renderModal(event: typeof baseEvent & Record<string, unknown>) {
  return render(
    <LiveRegionProvider>
      <RegisterModal event={event} isOpen onClose={() => {}} />
    </LiveRegionProvider>
  );
}

beforeEach(() => {
  mocks.register.mockReset();
  mocks.toastError.mockReset();
});

describe("AC-006: public registration questions are rendered safely", () => {
  test("AC-006 TEST-035: active questions render in order with help and archived questions are hidden", async () => {
    const user = userEvent.setup();
    renderModal({
      ...baseEvent,
      registrationQuestions: [
        {
          questionId: "q-topics",
          label: "Topics",
          helpText: "Pick the sessions you care about.",
          type: "checkbox",
          required: false,
          options: ["React", "Convex"],
          position: 2,
        },
        {
          questionId: "q-text",
          label: "Dietary requirements",
          helpText: "We use this on your badge.",
          type: "short_text",
          required: true,
          position: 0,
        },
        {
          questionId: "q-meal",
          label: "Meal",
          type: "single_select",
          required: true,
          options: ["Vegan", "Chicken"],
          position: 1,
        },
        {
          questionId: "q-old",
          label: "Archived question",
          type: "short_text",
          required: false,
          position: 3,
          archivedAt: 1,
        },
      ],
    });

    const textInput = screen.getByRole("textbox", {
      name: /Dietary requirements/i,
    });
    expect(textInput).toHaveAttribute("id", answerFieldId("q-text"));
    expect(textInput).toHaveAttribute(
      "aria-describedby",
      answerHelpId("q-text")
    );
    expect(screen.getByText("We use this on your badge.")).toBeInTheDocument();

    const group = screen.getByRole("group", { name: /Topics/i });
    expect(group).toHaveAttribute("id", answerFieldId("q-topics"));
    expect(
      screen.getByText("Pick the sessions you care about.")
    ).toBeInTheDocument();

    await user.click(document.getElementById(answerFieldId("q-meal")) as HTMLElement);
    expect(await screen.findByRole("option", { name: "Vegan" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Chicken" })).toBeInTheDocument();
    await user.keyboard("{Escape}");

    expect(screen.queryByText("Archived question")).not.toBeInTheDocument();
    expect(screen.getByText("Registration questions")).toBeInTheDocument();
    expect(screen.getByText(/shared with the event organizer/i)).toBeInTheDocument();
  });
});

describe("AC-007: invalid answers are blocked before submission and announced inline", () => {
  test("AC-007 TEST-036: missing required answers focus the first invalid field and never call the mutation", async () => {
    const user = userEvent.setup();
    renderModal({
      ...baseEvent,
      registrationQuestions: [
        {
          questionId: "q-text",
          label: "Dietary requirements",
          type: "short_text",
          required: true,
          position: 0,
        },
        {
          questionId: "q-topics",
          label: "Topics",
          type: "checkbox",
          required: true,
          options: ["React", "Convex"],
          position: 1,
        },
      ],
    });

    await user.click(screen.getByRole("button", { name: /^register$/i }));

    expect(screen.getByText("This question is required.")).toBeInTheDocument();
    expect(screen.getByText("Select at least one option.")).toBeInTheDocument();
    expect(mocks.register).not.toHaveBeenCalled();

    const textInput = screen.getByRole("textbox", {
      name: /Dietary requirements/i,
    });
    expect(document.activeElement).toBe(textInput);
    expect(textInput).toHaveAttribute(
      "aria-describedby",
      answerErrorId("q-text")
    );
    expect(textInput).toHaveAttribute("aria-invalid", "true");
    expect(
      await screen.findByText(/Please answer the highlighted questions/i)
    ).toBeInTheDocument();
  });

  test("AC-007 TEST-037: server-side answer failures are shown inline and announced", async () => {
    const user = userEvent.setup();
    mocks.register.mockRejectedValue(
      new Error("Choose only from the current options.")
    );
    renderModal({
      ...baseEvent,
      registrationQuestions: [
        {
          questionId: "q-text",
          label: "Dietary requirements",
          type: "short_text",
          required: false,
          position: 0,
        },
      ],
    });

    await user.click(screen.getByRole("button", { name: /^register$/i }));

    expect(
      await screen.findByText("Choose only from the current options.")
    ).toBeInTheDocument();
    expect(mocks.toastError).toHaveBeenCalledWith(
      "Choose only from the current options."
    );
    expect(mocks.register).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText(/Choose only from the current options/i, {
        selector: 'p[role="alert"]',
      })
    ).toBeInTheDocument();
  });
});

describe("AC-009: events without questions keep the existing registration flow", () => {
  test("AC-009 TEST-038: an event with no questions registers without an answers payload", async () => {
    const user = userEvent.setup();
    mocks.register.mockResolvedValue("registration_1");
    renderModal(baseEvent);

    expect(screen.queryByText("Registration questions")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^register$/i }));

    expect(await screen.findByRole("button", { name: /view my ticket/i })).toBeInTheDocument();
    expect(mocks.register).toHaveBeenCalledTimes(1);
    expect(mocks.register).toHaveBeenCalledWith({ eventId: "event_1" });

    await user.click(screen.getByRole("button", { name: /view my ticket/i }));
    expect(mocks.register).toHaveBeenCalledTimes(1);
  });
});

describe("AC-006: question text stays inert and the form fits a 360px viewport", () => {
  test("AC-006 TEST-049: labels, help text, and options render as text and the dialog stays narrow", () => {
    const payload = '<img src=x onerror="alert(1)">';
    const { container } = renderModal({
      ...baseEvent,
      registrationQuestions: [
        {
          questionId: "q-html",
          label: payload,
          helpText: payload,
          type: "checkbox",
          required: false,
          options: [payload, "Plain option"],
          position: 0,
        },
      ],
    });

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText(payload, { selector: "legend" })).toBeInTheDocument();
    expect(screen.getByText(payload, { selector: "p" })).toBeInTheDocument();
    expect(screen.getByLabelText(payload)).toBeInTheDocument();
    expect(screen.getByLabelText("Plain option")).toBeInTheDocument();
    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("sm:max-w-md");
    expect(dialog.className).not.toContain("max-w-4xl");
  });
});

describe("AC-007: limits and membership are validated before submission", () => {
  test("AC-007 TEST-050: answers are capped at the question limits before submission", async () => {
    const user = userEvent.setup();
    renderModal({
      ...baseEvent,
      registrationQuestions: [
        {
          questionId: "q-short",
          label: "Company",
          type: "short_text",
          required: false,
          position: 0,
        },
        {
          questionId: "q-long",
          label: "Bio",
          type: "long_text",
          required: false,
          position: 1,
        },
      ],
    });

    const short = screen.getByRole("textbox", { name: /Company/i });
    const long = screen.getByRole("textbox", { name: /Bio/i });
    expect(short).toHaveAttribute("maxlength", String(MAX_SHORT_ANSWER_LENGTH));
    expect(long).toHaveAttribute("maxlength", String(MAX_LONG_ANSWER_LENGTH));

    // Pasting is the realistic way to exceed a capped field, so set the value
    // the way a paste would and confirm the component keeps the form usable.
    await user.click(short);
    await user.paste("x".repeat(MAX_SHORT_ANSWER_LENGTH + 20));
    expect((short as HTMLInputElement).value.length).toBeLessThanOrEqual(
      MAX_SHORT_ANSWER_LENGTH
    );
    await user.click(long);
    await user.paste("y".repeat(MAX_LONG_ANSWER_LENGTH + 20));
    expect((long as HTMLTextAreaElement).value.length).toBeLessThanOrEqual(
      MAX_LONG_ANSWER_LENGTH
    );

    expect(mocks.register).not.toHaveBeenCalled();
  });
});