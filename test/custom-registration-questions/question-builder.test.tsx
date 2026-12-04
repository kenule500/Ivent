// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => {
  const mutationNames = ["add", "update", "reorder", "archive", "restore"] as const;
  const mutations = {
    add: vi.fn(),
    update: vi.fn(),
    reorder: vi.fn(),
    archive: vi.fn(),
    restore: vi.fn(),
  };
  return {
    mutations,
    mutationNames,
    data: {
      active: [] as Array<Record<string, unknown>>,
      archived: [] as Array<Record<string, unknown>>,
      answeredQuestionIds: [] as string[],
    },
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    confirm: vi.fn(),
    nextMutation: 0,
  };
});

vi.mock("@/hooks/useConvexQuery", () => ({
  useConvexQuery: () => ({
    data: {
      active: mocks.data.active,
      archived: mocks.data.archived,
      answeredQuestionIds: mocks.data.answeredQuestionIds,
    },
    isLoading: false,
  }),
  useConvexMutation: () => {
    const name = mocks.mutationNames[mocks.nextMutation % mocks.mutationNames.length];
    mocks.nextMutation += 1;
    return { mutate: mocks.mutations[name], isLoading: false };
  },
}));
vi.mock("@/convex/_generated/api", () => ({
  api: {
    registrationQuestions: {
      listForOrganizer: { __apiName: "registrationQuestions.listForOrganizer" },
      addQuestion: { __apiName: "registrationQuestions.addQuestion" },
      updateQuestion: { __apiName: "registrationQuestions.updateQuestion" },
      reorderQuestions: { __apiName: "registrationQuestions.reorderQuestions" },
      archiveQuestion: { __apiName: "registrationQuestions.archiveQuestion" },
      restoreQuestion: { __apiName: "registrationQuestions.restoreQuestion" },
    },
  },
}));
vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

import { RegistrationQuestionsBuilder } from "@/components/event-edit/registration-questions-builder";

const eventId = "event_1" as never;

function makeQuestion(
  overrides: Partial<{
    questionId: string;
    label: string;
    helpText: string;
    type: "short_text" | "long_text" | "single_select" | "checkbox";
    required: boolean;
    options: string[];
    position: number;
    archivedAt: number;
  }> = {}
) {
  return {
    questionId: "q-1",
    label: "Dietary requirements",
    type: "short_text" as const,
    required: false,
    position: 0,
    ...overrides,
  };
}

beforeEach(() => {
  mocks.nextMutation = 0;
  mocks.data.active = [];
  mocks.data.archived = [];
  mocks.data.answeredQuestionIds = [];
  for (const mutation of Object.values(mocks.mutations)) {
    mutation.mockReset();
    mutation.mockResolvedValue(undefined);
  }
  mocks.toastSuccess.mockReset();
  mocks.toastError.mockReset();
  mocks.confirm.mockReset();
  mocks.confirm.mockReturnValue(true);
  vi.spyOn(window, "confirm").mockImplementation(mocks.confirm);
});

describe("AC-001: organizers can add questions", () => {
  test("AC-001 TEST-039: the add form submits normalized values and clears after success", async () => {
    const user = userEvent.setup();
    render(<RegistrationQuestionsBuilder eventId={eventId} />);

    const labelInput = screen.getByLabelText(/Question label/i);
    const helpInput = screen.getByLabelText(/Help text/i);
    await user.type(labelInput, "  Company  ");
    await user.type(helpInput, "  Shown on your badge.  ");
    await user.click(screen.getByLabelText(/Required/i));
    await user.click(screen.getByRole("button", { name: /^Add question$/i }));

    expect(mocks.mutations.add).toHaveBeenCalledTimes(1);
    expect(mocks.mutations.add).toHaveBeenCalledWith({
      eventId,
      label: "Company",
      helpText: "Shown on your badge.",
      type: "short_text",
      required: true,
      options: undefined,
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Question added");
    expect(labelInput).toHaveValue("");
    expect(helpInput).toHaveValue("");
    expect(screen.getByLabelText(/Required/i)).not.toBeChecked();
  });
});

describe("AC-003: invalid drafts are rejected with field-level errors", () => {
  test("AC-003 TEST-040: a choice question needs at least two options and does not call the mutation", async () => {
    const user = userEvent.setup();
    render(<RegistrationQuestionsBuilder eventId={eventId} />);

    await user.type(screen.getByLabelText(/Question label/i), "Meal");
    await user.click(
      document.getElementById("registration-question-type") as HTMLElement
    );
    await user.click(await screen.findByRole("option", { name: "Single select" }));
    await user.type(
      screen.getByLabelText(/Options/i),
      "Vegan"
    );

    await user.click(screen.getByRole("button", { name: /^Add question$/i }));

    expect(mocks.mutations.add).not.toHaveBeenCalled();
    expect(screen.getByText(/Add at least 2 options/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Options/i)).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    const options = screen.getByLabelText(/Options/i);
    expect(options).toHaveAttribute(
      "aria-describedby",
      "registration-question-options-error"
    );
  });
});

describe("AC-005: archive and restore keep definitions and answers intact", () => {
  test("AC-005 TEST-041: answered questions lock their type and archive/restore call the right mutation", async () => {
    mocks.data.active = [
      makeQuestion({
        questionId: "q-answered",
        label: "Dietary requirements",
        type: "single_select",
        options: ["Vegan", "Chicken"],
      }),
    ];
    mocks.data.archived = [
      makeQuestion({
        questionId: "q-archived",
        label: "Old question",
        archivedAt: 1,
        position: 1,
      }),
    ];
    mocks.data.answeredQuestionIds = ["q-answered"];

    const user = userEvent.setup();
    render(<RegistrationQuestionsBuilder eventId={eventId} />);

    expect(screen.getByText(/has answers/i)).toBeInTheDocument();
    expect(screen.getByText("Archived questions")).toBeInTheDocument();
    expect(screen.getByText(/hidden from new/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit Dietary requirements" }));
    expect(
      screen.getByText(/its type cannot be changed/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: /Answer type/i })
    ).toBeDisabled();

    await user.click(
      screen.getByRole("button", { name: "Archive Dietary requirements" })
    );
    expect(mocks.confirm).toHaveBeenCalledTimes(1);
    expect(mocks.mutations.archive).toHaveBeenCalledWith({
      eventId,
      questionId: "q-answered",
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Question archived");

    await user.click(screen.getByRole("button", { name: "Restore" }));
    expect(mocks.mutations.restore).toHaveBeenCalledWith({
      eventId,
      questionId: "q-archived",
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Question restored");
  });
});

describe("AC-017: the builder is keyboard-operable and accessible", () => {
  test("AC-017 TEST-042: every icon-only and form control has an accessible name", async () => {
    mocks.data.active = [
      makeQuestion({ questionId: "q-one", label: "First", position: 0 }),
      makeQuestion({ questionId: "q-two", label: "Second", position: 1 }),
    ];
    mocks.data.archived = [
      makeQuestion({ questionId: "q-old", label: "Old", archivedAt: 1, position: 2 }),
    ];

    render(<RegistrationQuestionsBuilder eventId={eventId} />);

    expect(
      screen.getByRole("button", { name: "Move First down" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move Second up" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit First" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Archive Second" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restore" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Move First down" })
    ).toBeEnabled();
    await userEvent.tab();
    expect(document.activeElement).toHaveAccessibleName();
  });

  test("AC-017 TEST-043: validation moves focus to the first invalid field", async () => {
    const user = userEvent.setup();
    render(<RegistrationQuestionsBuilder eventId={eventId} />);

    await user.click(screen.getByRole("button", { name: /^Add question$/i }));

    expect(screen.getByText(/Question label is required/i)).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByLabelText(/Question label/i));
  });
});
