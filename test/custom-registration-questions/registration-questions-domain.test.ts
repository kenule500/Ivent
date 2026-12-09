import { describe, expect, test } from "vitest";

import {
  MAX_LONG_ANSWER_LENGTH,
  MAX_QUESTION_HELP_LENGTH,
  MAX_QUESTION_LABEL_LENGTH,
  answerDisplayValue,
  buildRegistrationQuestionCsvColumns,
  orderQuestionsForDisplay,
  toPublicRegistrationQuestions,
  validateQuestionDraft,
  validateRegistrationAnswers,
} from "../../lib/registrationQuestions";
import { escapeCsvField, serializeCsv } from "../../lib/csv";
import { makeQuestion, makeQuestionDraft } from "./helpers";

describe("custom registration question rules", () => {
  test("AC-003 TEST-012: question labels are required, single-line, bounded, and unique", () => {
    const existing = [makeQuestion({ questionId: "q-existing", label: "Company" })];

    const blank = validateQuestionDraft(makeQuestionDraft({ label: "   " }), existing);
    expect(blank.ok).toBe(false);
    if (!blank.ok) expect(blank.errors.label).toMatch(/required/i);

    const multiline = validateQuestionDraft(
      makeQuestionDraft({ label: "Line one\nLine two" }),
      existing
    );
    expect(multiline.ok).toBe(false);
    if (!multiline.ok) expect(multiline.errors.label).toMatch(/single line/i);

    const control = validateQuestionDraft(
      makeQuestionDraft({ label: "Company\u0007" }),
      existing
    );
    expect(control.ok).toBe(false);
    if (!control.ok) expect(control.errors.label).toMatch(/control characters/i);

    const tooLong = validateQuestionDraft(
      makeQuestionDraft({ label: "a".repeat(MAX_QUESTION_LABEL_LENGTH + 1) }),
      existing
    );
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.errors.label).toMatch(/characters or fewer/i);

    const duplicate = validateQuestionDraft(
      makeQuestionDraft({ label: "  company  " }),
      existing
    );
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.errors.label).toMatch(/already exists/i);

    const editingSelf = validateQuestionDraft(
      makeQuestionDraft({ label: "company" }),
      existing,
      "q-existing"
    );
    expect(editingSelf.ok).toBe(true);
  });

  test("AC-003 TEST-013: help text and choice options enforce their limits", () => {
    const existing: ReturnType<typeof makeQuestion>[] = [];

    const longHelp = validateQuestionDraft(
      makeQuestionDraft({ helpText: "h".repeat(MAX_QUESTION_HELP_LENGTH + 1) }),
      existing
    );
    expect(longHelp.ok).toBe(false);
    if (!longHelp.ok) expect(longHelp.errors.helpText).toMatch(/characters or fewer/i);

    const tooFew = validateQuestionDraft(
      makeQuestionDraft({ type: "single_select", options: ["Only one"] }),
      existing
    );
    expect(tooFew.ok).toBe(false);
    if (!tooFew.ok) expect(tooFew.errors.options).toMatch(/at least 2/i);

    const tooMany = validateQuestionDraft(
      makeQuestionDraft({
        type: "checkbox",
        options: Array.from({ length: 21 }, (_, index) => `Option ${index + 1}`),
      }),
      existing
    );
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.errors.options).toMatch(/at most 20/i);

    const blankOption = validateQuestionDraft(
      makeQuestionDraft({ type: "single_select", options: ["Vegan", "  "] }),
      existing
    );
    expect(blankOption.ok).toBe(false);
    if (!blankOption.ok) expect(blankOption.errors.options).toMatch(/blank/i);

    const duplicateOption = validateQuestionDraft(
      makeQuestionDraft({
        type: "checkbox",
        options: ["Morning", "morning", "Evening"],
      }),
      existing
    );
    expect(duplicateOption.ok).toBe(false);
    if (!duplicateOption.ok) expect(duplicateOption.errors.options).toMatch(/unique/i);

    const longOption = validateQuestionDraft(
      makeQuestionDraft({
        type: "single_select",
        options: ["x".repeat(101), "Second"],
      }),
      existing
    );
    expect(longOption.ok).toBe(false);
    if (!longOption.ok) expect(longOption.errors.options).toMatch(/characters or fewer/i);

    const optionsOnText = validateQuestionDraft(
      makeQuestionDraft({ type: "short_text", options: ["One", "Two"] }),
      existing
    );
    expect(optionsOnText.ok).toBe(false);
    if (!optionsOnText.ok) expect(optionsOnText.errors.options).toMatch(/cannot have options/i);

    const valid = validateQuestionDraft(
      makeQuestionDraft({
        label: "Meal choice",
        type: "single_select",
        options: [" Vegan ", "Chicken"],
        required: true,
      }),
      existing
    );
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.question.label).toBe("Meal choice");
      expect(valid.question.options).toEqual(["Vegan", "Chicken"]);
    }
  });

  test("AC-003 TEST-051: tab and C1 control characters are rejected in labels and options", () => {
    const invalidLabels = [
      ["tab", "Com\u0009pany"],
      ["DEL", "Com\u007fpany"],
      ["C1 start", "Com\u0080pany"],
      ["NEL", "Com\u0085pany"],
      ["C1 end", "Com\u009fpany"],
    ] as const;

    for (const [name, label] of invalidLabels) {
      const result = validateQuestionDraft(makeQuestionDraft({ label }), []);
      expect(result.ok, name).toBe(false);
      if (!result.ok) expect(result.errors.label).toMatch(/control characters/i);
    }

    const invalidOptions = [
      ["tab", "Veg\u0009an"],
      ["C1", "Veg\u009fan"],
    ] as const;

    for (const [name, option] of invalidOptions) {
      const result = validateQuestionDraft(
        makeQuestionDraft({
          type: "single_select",
          options: ["Vegan", "Chicken", option],
        }),
        []
      );
      expect(result.ok, name).toBe(false);
      if (!result.ok) expect(result.errors.options).toMatch(/control characters/i);
    }

    const valid = validateQuestionDraft(
      makeQuestionDraft({
        label: "Café ☕",
        type: "single_select",
        options: ["Vegan", "Chicken"],
      }),
      []
    );
    expect(valid.ok).toBe(true);
  });
  test("AC-005 TEST-014: public questions are active-only and displayed in organizer order", () => {
    const questions = [
      makeQuestion({ questionId: "q-last", label: "Last", position: 2 }),
      makeQuestion({
        questionId: "q-archived",
        label: "Archived",
        position: 1,
        archivedAt: 100,
      }),
      makeQuestion({ questionId: "q-first", label: "First", position: 0 }),
      makeQuestion({ questionId: "q-second", label: "Second", position: 1 }),
    ];

    expect(toPublicRegistrationQuestions(questions).map((question) => question.label)).toEqual([
      "First",
      "Second",
      "Last",
    ]);
    expect(orderQuestionsForDisplay(questions).map((question) => question.label)).toEqual([
      "First",
      "Second",
      "Last",
      "Archived",
    ]);
  });

  test("AC-007 TEST-015: required, text, single-select, and checkbox answers are validated", () => {
    const required = makeQuestion({
      questionId: "q-required",
      label: "Required answer",
      type: "short_text",
      required: true,
    });
    const shortText = makeQuestion({
      questionId: "q-short",
      label: "Short text",
      type: "short_text",
      required: false,
    });
    const longText = makeQuestion({
      questionId: "q-long",
      label: "Long text",
      type: "long_text",
      required: false,
    });
    const single = makeQuestion({
      questionId: "q-single",
      label: "Meal choice",
      type: "single_select",
      required: false,
      options: ["Vegan", "Chicken"],
    });
    const checkbox = makeQuestion({
      questionId: "q-checkbox",
      label: "Sessions",
      type: "checkbox",
      required: false,
      options: ["Morning", "Afternoon"],
    });
    const questions = [required, shortText, longText, single, checkbox];

    const missingRequired = validateRegistrationAnswers(questions, [
      { questionId: "q-short", values: ["  "] },
    ]);
    expect(missingRequired.ok).toBe(false);
    if (!missingRequired.ok) {
      expect(missingRequired.errors["q-required"]).toMatch(/required/i);
    }

    const multilineShort = validateRegistrationAnswers(questions, [
      { questionId: "q-required", values: ["Line one\nLine two"] },
    ]);
    expect(multilineShort.ok).toBe(false);
    if (!multilineShort.ok) {
      expect(multilineShort.errors["q-required"]).toMatch(/single line/i);
    }

    const tooLongShort = validateRegistrationAnswers(questions, [
      { questionId: "q-required", values: ["a".repeat(201)] },
    ]);
    expect(tooLongShort.ok).toBe(false);
    if (!tooLongShort.ok) {
      expect(tooLongShort.errors["q-required"]).toMatch(/characters or fewer/i);
    }

    const tooLongLong = validateRegistrationAnswers(questions, [
      { questionId: "q-required", values: ["Fine"] },
      { questionId: "q-long", values: ["a".repeat(MAX_LONG_ANSWER_LENGTH + 1)] },
    ]);
    expect(tooLongLong.ok).toBe(false);
    if (!tooLongLong.ok) {
      expect(tooLongLong.errors["q-long"]).toMatch(/characters or fewer/i);
    }

    const invalidSingle = validateRegistrationAnswers(questions, [
      { questionId: "q-required", values: ["Fine"] },
      { questionId: "q-single", values: ["Pizza"] },
    ]);
    expect(invalidSingle.ok).toBe(false);
    if (!invalidSingle.ok) {
      expect(invalidSingle.errors["q-single"]).toMatch(/current options/i);
    }

    const invalidCheckbox = validateRegistrationAnswers(questions, [
      { questionId: "q-required", values: ["Fine"] },
      { questionId: "q-checkbox", values: ["Morning", "Evening"] },
    ]);
    expect(invalidCheckbox.ok).toBe(false);
    if (!invalidCheckbox.ok) {
      expect(invalidCheckbox.errors["q-checkbox"]).toMatch(/current options/i);
    }

    const valid = validateRegistrationAnswers(questions, [
      { questionId: "q-required", values: ["Hello"] },
      { questionId: "q-short", values: ["  "] },
      { questionId: "q-long", values: ["A longer answer\nwith two lines"] },
      { questionId: "q-single", values: ["Vegan"] },
      { questionId: "q-checkbox", values: ["Morning", "Morning", "Afternoon"] },
    ]);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.answers).toEqual([
        { questionId: "q-required", values: ["Hello"] },
        { questionId: "q-long", values: ["A longer answer\nwith two lines"] },
        { questionId: "q-single", values: ["Vegan"] },
        { questionId: "q-checkbox", values: ["Morning", "Afternoon"] },
      ]);
    }
  });

  test("AC-007 TEST-016: unknown, archived, duplicate, and malformed answer ids are rejected", () => {
    const active = makeQuestion({ questionId: "q-active", label: "Active" });
    const archived = makeQuestion({
      questionId: "q-archived",
      label: "Archived",
      archivedAt: 200,
    });
    const questions = [active, archived];

    const unknown = validateRegistrationAnswers(questions, [
      { questionId: "q-unknown", values: ["value"] },
    ]);
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.errors["q-unknown"]).toMatch(/not available/i);

    const archivedAnswer = validateRegistrationAnswers(questions, [
      { questionId: "q-archived", values: ["value"] },
    ]);
    expect(archivedAnswer.ok).toBe(false);
    if (!archivedAnswer.ok) expect(archivedAnswer.errors["q-archived"]).toMatch(/not available/i);

    const duplicate = validateRegistrationAnswers(questions, [
      { questionId: "q-active", values: ["one"] },
      { questionId: "q-active", values: ["two"] },
    ]);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.errors["q-active"]).toMatch(/more than once/i);

    const checkboxQuestion = makeQuestion({
      questionId: "q-box",
      type: "checkbox",
      options: ["A", "B"],
    });
    const malformed = validateRegistrationAnswers([checkboxQuestion], [
      { questionId: "q-box", values: "A" as unknown as string[] },
    ]);
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) expect(malformed.errors["q-box"]).toMatch(/valid answer/i);

    const tooManyAnswers = validateRegistrationAnswers(
      questions,
      Array.from({ length: 51 }, (_, index) => ({
        questionId: `q-${index}`,
        values: ["value"],
      }))
    );
    expect(tooManyAnswers.ok).toBe(false);
    if (!tooManyAnswers.ok) expect(tooManyAnswers.errors.answers).toMatch(/too many/i);
  });

  test("AC-008 TEST-017: only non-empty answers are normalized and checkbox selections are de-duplicated", () => {
    const text = makeQuestion({ questionId: "q-text", label: "Dietary" });
    const single = makeQuestion({
      questionId: "q-single",
      label: "Meal",
      type: "single_select",
    options: ["Vegan", "Chicken"],
    });
    const checkbox = makeQuestion({
      questionId: "q-checkbox",
      label: "Sessions",
      type: "checkbox",
      options: ["Morning", "Afternoon"],
    });

    const result = validateRegistrationAnswers([text, single, checkbox], [
      { questionId: "q-text", values: ["  "] },
      { questionId: "q-single", values: ["Vegan"] },
      { questionId: "q-checkbox", values: ["Afternoon", "Morning", "Afternoon"] },
    ]);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.answers).toEqual([
        { questionId: "q-single", values: ["Vegan"] },
        { questionId: "q-checkbox", values: ["Afternoon", "Morning"] },
      ]);
    }
    expect(answerDisplayValue({ answers: result.ok ? result.answers : [] }, "q-checkbox")).toBe(
      "Afternoon; Morning"
    );
    expect(answerDisplayValue({ answers: result.ok ? result.answers : [] }, "q-text")).toBeUndefined();
  });

  test("AC-012 TEST-018: CSV columns follow active-first order and leave missing answers empty", () => {
    const questions = [
      makeQuestion({ questionId: "q-archived", label: "Archived note", position: 1, archivedAt: 50 }),
      makeQuestion({ questionId: "q-second", label: "Company", position: 1 }),
      makeQuestion({ questionId: "q-first", label: "Role", position: 0 }),
    ];
    const columns = buildRegistrationQuestionCsvColumns<{
      answers?: { questionId: string; values: string[] }[];
    }>(questions);

    expect(columns.map((column) => column.header)).toEqual(["Role", "Company", "Archived note"]);
    expect(columns.map((column) => column.key)).toEqual([
      "question:q-first",
      "question:q-second",
      "question:q-archived",
    ]);

    const row = {
      answers: [
        { questionId: "q-first", values: ["Engineer"] },
        { questionId: "q-second", values: ["Acme"] },
      ],
    };
    expect(columns.map((column) => column.value(row))).toEqual(["Engineer", "Acme", ""]);
  });

  test("AC-013 TEST-019: CSV cells quote, double, neutralize, and preserve row boundaries", () => {
    expect(escapeCsvField('He said "hello"')).toBe('"He said ""hello"""');
    expect(escapeCsvField("=SUM(A1:A2)")).toBe('"\t=SUM(A1:A2)"');
    expect(escapeCsvField("+2348000000000")).toBe('"\t+2348000000000"');
    expect(escapeCsvField("@handle")).toBe('"\t@handle"');
    expect(escapeCsvField("-42")).toBe('"\t-42"');
    expect(escapeCsvField("line one\nline two")).toBe('"line one\nline two"');
    expect(escapeCsvField("\nline two")).toBe('"\t\nline two"');
    expect(escapeCsvField(null)).toBe('""');
    expect(escapeCsvField(undefined)).toBe('""');

    const csv = serializeCsv(
      [{ name: 'Ada "Countess"', note: "=1+1" }],
      [
        { key: "name", header: "Name", value: (row) => row.name },
        { key: "note", header: "Note", value: (row) => row.note },
      ],
      { lineEnding: "\n" }
    );

    expect(csv).toBe('"Name","Note"\n"Ada ""Countess""","\t=1+1"\n');
  });

  test("AC-015 TEST-020: existing answers keep the option text that was submitted", () => {
    const question = makeQuestion({
      questionId: "q-meal",
      label: "Meal choice",
      type: "single_select",
      options: ["Vegan", "Chicken"],
    });
    const stored = { answers: [{ questionId: "q-meal", values: ["Vegan"] }] };

    expect(answerDisplayValue(stored, "q-meal")).toBe("Vegan");

    const renamed = makeQuestion({
      ...question,
      label: "Meal preference",
      options: ["Vegetarian", "Chicken"],
    });
    expect(renamed.label).toBe("Meal preference");
    expect(answerDisplayValue(stored, "q-meal")).toBe("Vegan");
    expect(validateRegistrationAnswers([renamed], stored.answers).ok).toBe(false);
  });
});
