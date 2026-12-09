import type { CsvColumn } from "@/lib/csv";

/**
 * Shared registration-question domain (BP-007).
 *
 * This module is intentionally free of Convex and React imports so the builder,
 * the public form, the Convex mutations, and both CSV exporters can validate
 * and render exactly the same rules.
 */

export const REGISTRATION_QUESTION_TYPES = [
  "short_text",
  "long_text",
  "single_select",
  "checkbox",
] as const;

export type RegistrationQuestionType =
  (typeof REGISTRATION_QUESTION_TYPES)[number];

export const MAX_ACTIVE_REGISTRATION_QUESTIONS = 10;
export const MAX_TOTAL_REGISTRATION_QUESTIONS = 50;
export const MAX_QUESTION_LABEL_LENGTH = 200;
export const MAX_QUESTION_HELP_LENGTH = 300;
export const MAX_SHORT_ANSWER_LENGTH = 200;
export const MAX_LONG_ANSWER_LENGTH = 2_000;
export const MIN_QUESTION_OPTIONS = 2;
export const MAX_QUESTION_OPTIONS = 20;
export const MAX_OPTION_LENGTH = 100;

export interface RegistrationQuestion {
  questionId: string;
  label: string;
  helpText?: string;
  type: RegistrationQuestionType;
  required: boolean;
  options?: string[];
  position: number;
  archivedAt?: number;
}

export interface PublicRegistrationQuestion {
  questionId: string;
  label: string;
  helpText?: string;
  type: RegistrationQuestionType;
  required: boolean;
  options?: string[];
  position: number;
}

export interface RegistrationAnswer {
  questionId: string;
  values: string[];
}

export interface AnswerBearingRow {
  answers?: RegistrationAnswer[];
}

export interface RegistrationQuestionDraft {
  label: string;
  helpText?: string;
  type: RegistrationQuestionType;
  required: boolean;
  options?: string[];
}

export interface NormalizedRegistrationQuestion {
  label: string;
  helpText?: string;
  type: RegistrationQuestionType;
  required: boolean;
  options?: string[];
}

export type QuestionValidationResult =
  | { ok: true; question: NormalizedRegistrationQuestion }
  | { ok: false; errors: Record<string, string> };

export type AnswerValidationResult =
  | { ok: true; answers: RegistrationAnswer[] }
  | { ok: false; errors: Record<string, string> };

const SINGLE_LINE_BREAK = /[\r\n\u000b\u000c\u2028\u2029]/;
const SINGLE_LINE_CONTROL = /[\u0000-\u0008\u0009\u000e-\u001f\u007f-\u009f]/;

export function isRegistrationQuestionType(
  value: string
): value is RegistrationQuestionType {
  return (REGISTRATION_QUESTION_TYPES as readonly string[]).includes(value);
}

export function questionTypeLabel(type: RegistrationQuestionType): string {
  switch (type) {
    case "short_text":
      return "Short text";
    case "long_text":
      return "Long text";
    case "single_select":
      return "Single select";
    case "checkbox":
      return "Checkbox group";
  }
}

export function questionHasOptions(type: RegistrationQuestionType): boolean {
  return type === "single_select" || type === "checkbox";
}

/** Compare labels case-insensitively after trimming. */
export function labelKey(value: string): string {
  return value.trim().toLocaleLowerCase("en-US");
}

function validateSingleLine(
  value: string,
  fieldName: string,
  maxLength: number
): string | null {
  if (SINGLE_LINE_BREAK.test(value)) {
    return `${fieldName} must be a single line.`;
  }
  if (SINGLE_LINE_CONTROL.test(value)) {
    return `${fieldName} contains unsupported control characters.`;
  }
  if (value.length > maxLength) {
    return `${fieldName} must be ${maxLength} characters or fewer.`;
  }
  return null;
}

export function validateQuestionDraft(
  draft: RegistrationQuestionDraft,
  existing: readonly RegistrationQuestion[],
  excludeQuestionId?: string
): QuestionValidationResult {
  const errors: Record<string, string> = {};

  const label = draft.label.trim();
  if (label.length === 0) {
    errors.label = "Question label is required.";
  } else {
    const labelError = validateSingleLine(
      label,
      "Question label",
      MAX_QUESTION_LABEL_LENGTH
    );
    if (labelError) errors.label = labelError;
  }

  if (!isRegistrationQuestionType(draft.type)) {
    errors.type = "Choose a supported question type.";
  }

  if (typeof draft.required !== "boolean") {
    errors.required = "Choose whether the question is required.";
  }

  const helpTextRaw = (draft.helpText ?? "").trim();
  if (helpTextRaw.length > MAX_QUESTION_HELP_LENGTH) {
    errors.helpText = `Help text must be ${MAX_QUESTION_HELP_LENGTH} characters or fewer.`;
  }

  let options: string[] | undefined;
  if (questionHasOptions(draft.type)) {
    const rawOptions = draft.options ?? [];
    const cleaned = rawOptions.map((option) => option.trim());
    if (cleaned.length < MIN_QUESTION_OPTIONS) {
      errors.options = `Add at least ${MIN_QUESTION_OPTIONS} options.`;
    } else if (cleaned.length > MAX_QUESTION_OPTIONS) {
      errors.options = `Use at most ${MAX_QUESTION_OPTIONS} options.`;
    }

    const seenOptions = new Set<string>();
    for (let index = 0; index < cleaned.length; index += 1) {
      const option = cleaned[index];
      if (option.length === 0) {
        errors.options = "Options cannot be blank.";
        break;
      }
      const optionError = validateSingleLine(
        option,
        "Option",
        MAX_OPTION_LENGTH
      );
      if (optionError) {
        errors.options = optionError;
        break;
      }
      const key = labelKey(option);
      if (seenOptions.has(key)) {
        errors.options = "Options must be unique.";
        break;
      }
      seenOptions.add(key);
    }
    options = cleaned;
  } else if ((draft.options ?? []).length > 0) {
    errors.options = "Text questions cannot have options.";
  }

  if (Object.keys(errors).length === 0 && label.length > 0) {
    const duplicate = existing.find(
      (question) =>
        question.questionId !== excludeQuestionId &&
        labelKey(question.label) === labelKey(label)
    );
    if (duplicate) {
      errors.label = "A question with this label already exists for this event.";
    }
  }

  if (Object.keys(errors).length > 0 || !isRegistrationQuestionType(draft.type)) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    question: {
      label,
      helpText: helpTextRaw.length > 0 ? helpTextRaw : undefined,
      type: draft.type,
      required: draft.required,
      options,
    },
  };
}

export function sortActiveQuestions(
  questions: readonly RegistrationQuestion[] | undefined
): RegistrationQuestion[] {
  return (questions ?? [])
    .filter((question) => question.archivedAt === undefined)
    .slice()
    .sort((a, b) => a.position - b.position);
}

export function sortArchivedQuestions(
  questions: readonly RegistrationQuestion[] | undefined
): RegistrationQuestion[] {
  return (questions ?? [])
    .filter((question) => question.archivedAt !== undefined)
    .slice()
    .sort(
      (a, b) =>
        (a.archivedAt ?? 0) - (b.archivedAt ?? 0) || a.position - b.position
    );
}

/** Active questions in configured order, then archived questions by archival order. */
export function orderQuestionsForDisplay(
  questions: readonly RegistrationQuestion[] | undefined
): RegistrationQuestion[] {
  return [...sortActiveQuestions(questions), ...sortArchivedQuestions(questions)];
}

export function toPublicRegistrationQuestions(
  questions: readonly RegistrationQuestion[] | undefined
): PublicRegistrationQuestion[] {
  return sortActiveQuestions(questions).map(
    ({ questionId, label, helpText, type, required, options, position }) => ({
      questionId,
      label,
      helpText,
      type,
      required,
      options,
      position,
    })
  );
}

function maxAnswerLength(type: RegistrationQuestionType): number {
  return type === "long_text"
    ? MAX_LONG_ANSWER_LENGTH
    : MAX_SHORT_ANSWER_LENGTH;
}

/**
 * Validate a submitted answer payload against the event's current questions.
 *
 * Unknown, archived, duplicate, cross-event, and out-of-vocabulary selections
 * are rejected. Empty optional answers are omitted from the returned array;
 * required empty answers produce a field-keyed error.
 */
export function validateRegistrationAnswers(
  questions: readonly RegistrationQuestion[] | undefined,
  input: readonly RegistrationAnswer[] | undefined
): AnswerValidationResult {
  const active = sortActiveQuestions(questions);
  const activeById = new Map(active.map((question) => [question.questionId, question]));
  const errors: Record<string, string> = {};
  const submitted = input ?? [];

  if (submitted.length > MAX_TOTAL_REGISTRATION_QUESTIONS) {
    return {
      ok: false,
      errors: { answers: "Too many answers were submitted." },
    };
  }

  const seen = new Set<string>();
  for (const answer of submitted) {
    if (seen.has(answer.questionId)) {
      errors[answer.questionId] = "This question was answered more than once.";
    }
    seen.add(answer.questionId);
  }

  const answersByQuestion = new Map<string, string[]>();

  for (const answer of submitted) {
    const question = activeById.get(answer.questionId);
    if (!question) {
      errors[answer.questionId] = "This question is not available for this event.";
      continue;
    }

    if (!Array.isArray(answer.values)) {
      errors[answer.questionId] = "Choose a valid answer.";
      continue;
    }

    const trimmed = answer.values.map((value) => value.trim());

    if (question.type === "short_text" || question.type === "long_text") {
      if (trimmed.length > 1) {
        errors[question.questionId] = "Provide one answer.";
        continue;
      }
      const value = trimmed[0] ?? "";
      if (value.length === 0) {
        answersByQuestion.set(question.questionId, []);
        continue;
      }
      if (question.type === "short_text" && SINGLE_LINE_BREAK.test(value)) {
        errors[question.questionId] = "This answer must be a single line.";
        continue;
      }
      if (SINGLE_LINE_CONTROL.test(value)) {
        errors[question.questionId] = "This answer contains unsupported characters.";
        continue;
      }
      if (value.length > maxAnswerLength(question.type)) {
        errors[question.questionId] =
          `This answer must be ${maxAnswerLength(question.type)} characters or fewer.`;
        continue;
      }
      answersByQuestion.set(question.questionId, [value]);
      continue;
    }

    const options = question.options ?? [];
    const optionLookup = new Map(options.map((option) => [option, option]));

    if (question.type === "single_select") {
      if (trimmed.length > 1) {
        errors[question.questionId] = "Choose one option.";
        continue;
      }
      const value = trimmed[0] ?? "";
      if (value.length === 0) {
        answersByQuestion.set(question.questionId, []);
        continue;
      }
      const current = optionLookup.get(value);
      if (!current) {
        errors[question.questionId] = "Choose one of the current options.";
        continue;
      }
      answersByQuestion.set(question.questionId, [current]);
      continue;
    }

    const selected: string[] = [];
    const selectedKeys = new Set<string>();
    let invalidOption = false;
    for (const value of trimmed) {
      if (value.length === 0) continue;
      const current = optionLookup.get(value);
      if (!current) {
        invalidOption = true;
        break;
      }
      if (selectedKeys.has(current)) continue;
      selectedKeys.add(current);
      selected.push(current);
    }
    if (invalidOption) {
      errors[question.questionId] = "Choose only from the current options.";
      continue;
    }
    answersByQuestion.set(question.questionId, selected);
  }

  const normalized: RegistrationAnswer[] = [];
  for (const question of active) {
    if (errors[question.questionId]) {
      continue;
    }
    const values = answersByQuestion.get(question.questionId) ?? [];
    if (values.length === 0) {
      if (question.required) {
        errors[question.questionId] =
          question.type === "checkbox"
            ? "Select at least one option."
            : "This question is required.";
      }
      continue;
    }
    normalized.push({ questionId: question.questionId, values });
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, answers: normalized };
}

/** Human-readable answer for organizer views; undefined when unanswered. */
export function answerDisplayValue(
  row: AnswerBearingRow,
  questionId: string
): string | undefined {
  const answer = row.answers?.find((item) => item.questionId === questionId);
  if (!answer || answer.values.length === 0) return undefined;
  return answer.values.join("; ");
}

/** Dynamic CSV columns appended after the existing registration columns. */
export function buildRegistrationQuestionCsvColumns<T extends AnswerBearingRow>(
  questions: readonly RegistrationQuestion[] | undefined
): CsvColumn<T>[] {
  return orderQuestionsForDisplay(questions).map((question) => ({
    key: `question:${question.questionId}`,
    header: question.label,
    value: (row: T) => answerDisplayValue(row, question.questionId) ?? "",
  }));
}

/** Field ids shared by the public form so errors can point at the right control. */
export function answerFieldId(questionId: string): string {
  return `registration-answer-${questionId}`;
}

export function answerErrorId(questionId: string): string {
  return `registration-answer-error-${questionId}`;
}

export function answerHelpId(questionId: string): string {
  return `registration-answer-help-${questionId}`;
}
