// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  checkIn: vi.fn(),
  blobCsv: "" as string,
}));

vi.mock("@/hooks/useConvexQuery", () => ({
  useConvexMutation: () => ({ mutate: mocks.checkIn, isLoading: false }),
  useConvexQuery: () => ({ data: undefined, isLoading: true }),
}));
vi.mock("@/convex/_generated/api", () => ({
  api: {
    registrations: { checkInAttendee: { __apiName: "registrations.checkInAttendee" } },
    events: { deleteEvent: { __apiName: "events.deleteEvent" } },
    eventEditing: {
      cancelEvent: { __apiName: "eventEditing.cancelEvent" },
      reinstateEvent: { __apiName: "eventEditing.reinstateEvent" },
    },
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ eventId: "event_1" }),
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/components/event-team/team-panel", () => ({ TeamPanel: () => null }));
vi.mock("@/components/event-edit/event-edit-dialog", () => ({
  EventEditDialog: () => null,
}));
vi.mock("../_components/qr-scanner-modal", () => ({ default: () => null }));

import { AttendeeCard } from "@/app/(main)/my-events/_components/attendee-card";
import type { RegistrationQuestion } from "@/lib/registrationQuestions";
import { buildCsvExport } from "@/lib/csv";
import { buildRegistrationQuestionCsvColumns } from "@/lib/registrationQuestions";

const question = (
  overrides: Partial<RegistrationQuestion> = {}
): RegistrationQuestion => ({
  questionId: "q-1",
  label: "Dietary requirements",
  type: "short_text",
  required: false,
  position: 0,
  ...overrides,
});

const registration = (answers?: Array<{ questionId: string; values: string[] }>) => ({
  _id: "reg_1" as never,
  _creationTime: 1,
  eventId: "event_1" as never,
  attendeeName: "Ada Lovelace",
  attendeeEmail: "ada@example.com",
  qrCode: "EVT-1-ABCD1234",
  checkedIn: false,
  status: "confirmed" as const,
  registeredAt: Date.parse("2026-01-05T10:00:00Z"),
  ...(answers ? { answers } : {}),
});

beforeEach(() => {
  mocks.checkIn.mockReset();
});

describe("AC-011: organizers see attendee answers where they are authorized", () => {
  test("AC-011 TEST-044: answered questions render in display order with blank answers omitted", () => {
    render(
      <AttendeeCard
        registration={registration([
          { questionId: "q-topics", values: ["React", "Convex"] },
          { questionId: "q-meal", values: ["Vegan"] },
          { questionId: "q-blank", values: [""] },
          { questionId: "q-unknown", values: ["orphan"] },
        ])}
        questions={[
          question({ questionId: "q-topics", label: "Topics", type: "checkbox", position: 2 }),
          question({ questionId: "q-meal", label: "Meal", type: "single_select", position: 1 }),
          question({ questionId: "q-blank", label: "Company", position: 3 }),
          question({ questionId: "q-unanswered", label: "Unanswered", position: 4 }),
        ]}
      />
    );

    const term = screen.getByText("Meal");
    const list = term.closest("dl");
    expect(list).not.toBeNull();
    const labels = Array.from(list!.querySelectorAll("dt")).map(
      (node) => node.textContent
    );
    expect(labels).toEqual(["Meal", "Topics", "Company"]);
    expect(screen.getByText("Vegan")).toBeInTheDocument();
    expect(screen.getByText("React; Convex")).toBeInTheDocument();
    expect(screen.queryByText("Unanswered")).not.toBeInTheDocument();
    expect(screen.queryByText("orphan")).not.toBeInTheDocument();
  });

  test("AC-011 TEST-045: a check-in projection without answers renders no answer block", () => {
    render(<AttendeeCard registration={registration()} questions={[question()]} />);

    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.queryByText("Dietary requirements")).not.toBeInTheDocument();
    expect(document.querySelector("dl")).toBeNull();
  });
});

describe("AC-012 and AC-013: the organizer CSV export carries question columns", () => {
  test("AC-012 TEST-046: this-event export appends question columns after existing columns", () => {
    const columns = [
      { key: "name", header: "Name", value: (row: { attendeeName: string }) => row.attendeeName },
      ...buildRegistrationQuestionCsvColumns<{
        attendeeName: string;
        answers?: Array<{ questionId: string; values: string[] }>;
      }>([
        question({ questionId: "q-role", label: "Role", position: 1 }),
        question({ questionId: "q-topics", label: "Topics", position: 2 }),
      ]),
    ];

    const result = buildCsvExport({
      module: "registrations",
      rows: [{ attendeeName: "Ada", answers: [{ questionId: "q-topics", values: ["React"] }] }],
      columns,
      dateStamp: "2026-01-01",
      lineEnding: "\n",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [header, row] = result.csv.split("\n");
    expect(header).toBe('"Name","Role","Topics"');
    expect(row).toBe('"Ada","","React"');
    // Archived questions stay in the export after the active ones.
    expect(
      buildRegistrationQuestionCsvColumns([
        question({ questionId: "q-old", label: "Old", position: 3, archivedAt: 5 }),
        question({ questionId: "q-new", label: "New", position: 0 }),
      ]).map((column) => column.header)
    ).toEqual(["New", "Old"]);
    expect(result.filename).toMatch(/^registrations-2026-01-01\.csv$/);
  });

  test("AC-013 TEST-047: answers that start with a formula character are neutralized in the export", () => {
    const result = buildCsvExport({
      module: "registrations",
      rows: [
        {
          attendeeName: "Ada",
          answers: [{ questionId: "q-role", values: ["=cmd|' /C calc'!A0"] }],
        },
      ],
      columns: buildRegistrationQuestionCsvColumns([
        question({ questionId: "q-role", label: "Role" }),
      ]),
      dateStamp: "2026-01-01",
      lineEnding: "\n",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.csv.split("\n")[1]).toBe('"\t=cmd|\' /C calc\'!A0"');
  });
});

describe("AC-015: historical answers survive later question edits", () => {
  test("AC-015 TEST-048: edited labels do not rewrite stored answers", () => {
    const stored = registration([
      { questionId: "q-entree", values: ["Steak"] },
    ]);
    const edited = [
      question({
        questionId: "q-entree",
        label: "Meal preference",
        type: "single_select",
        options: ["Steak", "Fish"],
        position: 0,
        archivedAt: 42,
      }),
    ];

    const { unmount } = render(
      <AttendeeCard registration={stored} questions={edited} />
    );
    expect(screen.getByText("Meal preference")).toBeInTheDocument();
    expect(screen.getByText("Steak")).toBeInTheDocument();
    unmount();

    const exportResult = buildCsvExport({
      module: "registrations",
      rows: [stored],
      columns: buildRegistrationQuestionCsvColumns(edited),
      dateStamp: "2026-01-01",
      lineEnding: "\n",
    });
    expect(exportResult.ok).toBe(true);
    if (!exportResult.ok) return;
    expect(exportResult.csv.split("\n")[0]).toBe('"Meal preference"');
    expect(exportResult.csv.split("\n")[1]).toBe('"Steak"');
  });
});
