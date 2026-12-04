"use client";

import { useRef, useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Loader2,
  PencilLine,
  Plus,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useConvexMutation, useConvexQuery } from "@/hooks/useConvexQuery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_ACTIVE_REGISTRATION_QUESTIONS,
  MAX_QUESTION_HELP_LENGTH,
  MAX_QUESTION_LABEL_LENGTH,
  MAX_TOTAL_REGISTRATION_QUESTIONS,
  questionHasOptions,
  questionTypeLabel,
  REGISTRATION_QUESTION_TYPES,
  sortActiveQuestions,
  validateQuestionDraft,
  type RegistrationQuestion,
  type RegistrationQuestionType,
} from "@/lib/registrationQuestions";

interface RegistrationQuestionsBuilderProps {
  eventId: Id<"events">;
  disabled?: boolean;
}

function blankOptionsText(question?: RegistrationQuestion): string {
  return question?.options?.join("\n") ?? "";
}

/**
 * Organizer question manager (BP-007).
 *
 * The builder owns its own query so edits made here are never lost when the
 * surrounding event form is saved. Archived questions remain visible and
 * restorable; deleting question definitions is intentionally impossible.
 */
export function RegistrationQuestionsBuilder({
  eventId,
  disabled = false,
}: RegistrationQuestionsBuilderProps) {
  const { data, isLoading } = useConvexQuery(
    api.registrationQuestions.listForOrganizer,
    { eventId }
  );
  const addQuestion = useConvexMutation(api.registrationQuestions.addQuestion);
  const updateQuestion = useConvexMutation(
    api.registrationQuestions.updateQuestion
  );
  const reorderQuestions = useConvexMutation(
    api.registrationQuestions.reorderQuestions
  );
  const archiveQuestion = useConvexMutation(
    api.registrationQuestions.archiveQuestion
  );
  const restoreQuestion = useConvexMutation(
    api.registrationQuestions.restoreQuestion
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [helpText, setHelpText] = useState("");
  const [type, setType] = useState<RegistrationQuestionType>("short_text");
  const [required, setRequired] = useState(false);
  const [optionsText, setOptionsText] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [busyQuestionId, setBusyQuestionId] = useState<string | null>(null);
  const labelRef = useRef<HTMLInputElement>(null);
  const helpTextRef = useRef<HTMLInputElement>(null);
  const optionsRef = useRef<HTMLTextAreaElement>(null);

  if (isLoading || !data) {
    return (
      <div className="rounded-lg border p-4 text-sm text-muted-foreground">
        <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
        Loading registration questions…
      </div>
    );
  }

  const active = sortActiveQuestions(data.active as RegistrationQuestion[]);
  const archived = data.archived as RegistrationQuestion[];
  const allQuestions = [...active, ...archived];
  const answered = new Set(data.answeredQuestionIds);
  const editingQuestion = editingId
    ? allQuestions.find((question) => question.questionId === editingId)
    : undefined;
  const typeLocked = editingQuestion
    ? answered.has(editingQuestion.questionId)
    : false;
  const atTotalLimit =
    allQuestions.length >= MAX_TOTAL_REGISTRATION_QUESTIONS;
  const atActiveLimit =
    active.length >= MAX_ACTIVE_REGISTRATION_QUESTIONS;
  const isBusy =
    addQuestion.isLoading ||
    updateQuestion.isLoading ||
    reorderQuestions.isLoading ||
    archiveQuestion.isLoading ||
    restoreQuestion.isLoading;
  const formDisabled = disabled || isBusy;

  const resetEditor = () => {
    setEditingId(null);
    setLabel("");
    setHelpText("");
    setType("short_text");
    setRequired(false);
    setOptionsText("");
    setFormErrors({});
  };

  const startEditing = (question: RegistrationQuestion) => {
    setEditingId(question.questionId);
    setLabel(question.label);
    setHelpText(question.helpText ?? "");
    setType(question.type);
    setRequired(question.required);
    setOptionsText(blankOptionsText(question));
    setFormErrors({});
  };

  const handleTypeChange = (value: string | null) => {
    if (!value) return;
    const next = value as RegistrationQuestionType;
    setType(next);
    if (!questionHasOptions(next)) setOptionsText("");
    setFormErrors((current) => ({ ...current, type: "", options: "" }));
  };

  const handleSave = async (submitEvent: React.FormEvent<HTMLFormElement>) => {
    submitEvent.preventDefault();
    if (formDisabled) return;

    if (!editingId && (atTotalLimit || atActiveLimit)) {
      toast.error(
        atActiveLimit
          ? `Archive a question first. At most ${MAX_ACTIVE_REGISTRATION_QUESTIONS} questions can be active.`
          : `This event already has the maximum of ${MAX_TOTAL_REGISTRATION_QUESTIONS} questions.`
      );
      return;
    }

    const validation = validateQuestionDraft(
      {
        label,
        helpText,
        type,
        required,
        options: questionHasOptions(type)
          ? optionsText.split("\n").map((option) => option.trim()).filter(Boolean)
          : undefined,
      },
      allQuestions,
      editingId ?? undefined
    );

    if (!validation.ok) {
      setFormErrors(validation.errors);
      // Focus the first error so keyboard users land on the control that needs
      // attention (AC-017).
      const firstInvalid = validation.errors.label
        ? labelRef.current
        : validation.errors.helpText
          ? helpTextRef.current
          : validation.errors.options
            ? optionsRef.current
            : null;
      firstInvalid?.focus();
      return;
    }

    try {
      if (editingId) {
        await updateQuestion.mutate({
          eventId,
          questionId: editingId,
          ...validation.question,
        });
        toast.success("Question updated");
      } else {
        await addQuestion.mutate({ eventId, ...validation.question });
        toast.success("Question added");
      }
      resetEditor();
    } catch {
      // useConvexMutation surfaces the server message as a toast.
    }
  };

  const moveQuestion = async (question: RegistrationQuestion, direction: -1 | 1) => {
    const index = active.findIndex(
      (candidate) => candidate.questionId === question.questionId
    );
    const target = index + direction;
    if (index < 0 || target < 0 || target >= active.length) return;

    const ordered = active.map((candidate) => candidate.questionId);
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    setBusyQuestionId(question.questionId);
    try {
      await reorderQuestions.mutate({ eventId, questionIds: ordered });
    } catch {
      // useConvexMutation surfaces the server message as a toast.
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleArchive = async (question: RegistrationQuestion) => {
    if (
      !window.confirm(
        `Archive "${question.label}"? It will be hidden from new registrations, but existing answers stay in attendee records and exports.`
      )
    ) {
      return;
    }

    setBusyQuestionId(question.questionId);
    try {
      await archiveQuestion.mutate({ eventId, questionId: question.questionId });
      if (editingId === question.questionId) resetEditor();
      toast.success("Question archived");
    } catch {
      // useConvexMutation surfaces the server message as a toast.
    } finally {
      setBusyQuestionId(null);
    }
  };

  const handleRestore = async (question: RegistrationQuestion) => {
    if (atActiveLimit) {
      toast.error(
        `Archive another question first. At most ${MAX_ACTIVE_REGISTRATION_QUESTIONS} questions can be active.`
      );
      return;
    }

    setBusyQuestionId(question.questionId);
    try {
      await restoreQuestion.mutate({ eventId, questionId: question.questionId });
      toast.success("Question restored");
    } catch {
      // useConvexMutation surfaces the server message as a toast.
    } finally {
      setBusyQuestionId(null);
    }
  };

  return (
    <section className="space-y-4 rounded-lg border p-4" aria-labelledby="registration-questions-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="registration-questions-heading" className="font-semibold">
            Registration questions
          </h3>
          <p className="text-xs text-muted-foreground">
            Ask attendees for extra information when they register. Answers appear
            in the organizer dashboard and CSV exports.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          {active.length}/{MAX_ACTIVE_REGISTRATION_QUESTIONS} active ·{" "}
          {allQuestions.length}/{MAX_TOTAL_REGISTRATION_QUESTIONS} total
        </p>
      </div>

      {active.length === 0 && archived.length === 0 && (
        <p className="rounded-md bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          No custom questions yet. Registration collects the ticket holder only.
        </p>
      )}

      {active.length > 0 && (
        <ul className="space-y-2">
          {active.map((question, index) => (
            <li
              key={question.questionId}
              className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <p className="font-medium">
                  {question.label}
                  {question.required && (
                    <span className="ml-1 text-destructive" aria-label="required">
                      *
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {questionTypeLabel(question.type)}
                  {answered.has(question.questionId) ? " · has answers" : ""}
                </p>
                {question.helpText && (
                  <p className="text-sm text-muted-foreground">{question.helpText}</p>
                )}
                {question.options && question.options.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Options: {question.options.join(", ")}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${question.label} up`}
                  disabled={formDisabled || index === 0 || busyQuestionId !== null}
                  onClick={() => void moveQuestion(question, -1)}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move ${question.label} down`}
                  disabled={
                    formDisabled ||
                    index === active.length - 1 ||
                    busyQuestionId !== null
                  }
                  onClick={() => void moveQuestion(question, 1)}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Edit ${question.label}`}
                  disabled={formDisabled || busyQuestionId !== null}
                  onClick={() => startEditing(question)}
                >
                  <PencilLine className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Archive ${question.label}`}
                  disabled={formDisabled || busyQuestionId !== null}
                  onClick={() => void handleArchive(question)}
                >
                  {busyQuestionId === question.questionId ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Archive className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-sm font-medium">Archived questions</h4>
          <ul className="space-y-2">
            {archived.map((question) => (
              <li
                key={question.questionId}
                className="flex flex-col gap-2 rounded-md border border-dashed p-3 text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {question.label}
                  </p>
                  <p className="text-xs">
                    {questionTypeLabel(question.type)} · hidden from new
                    registrations · answers retained
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  disabled={formDisabled || busyQuestionId !== null || atActiveLimit}
                  onClick={() => void handleRestore(question)}
                >
                  {busyQuestionId === question.questionId ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
                  )}
                  Restore
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-3 rounded-md bg-muted/30 p-3">
        <h4 className="text-sm font-medium">
          {editingId ? "Edit question" : "Add a question"}
        </h4>

        {!editingId && (atActiveLimit || atTotalLimit) && (
          <p className="text-xs text-destructive">
            {atActiveLimit
              ? `At most ${MAX_ACTIVE_REGISTRATION_QUESTIONS} active questions. Archive one to add another.`
              : `At most ${MAX_TOTAL_REGISTRATION_QUESTIONS} questions, including archived ones.`}
          </p>
        )}

        <div className="grid gap-2">
          <Label htmlFor="registration-question-label">Question label</Label>
          <Input
            ref={labelRef}
            id="registration-question-label"
            value={label}
            maxLength={MAX_QUESTION_LABEL_LENGTH}
            onChange={(event) => {
              setLabel(event.target.value);
              setFormErrors((current) => ({ ...current, label: "" }));
            }}
            aria-invalid={Boolean(formErrors.label)}
            aria-describedby={
              formErrors.label ? "registration-question-label-error" : undefined
            }
            disabled={formDisabled}
            placeholder="e.g. Dietary requirements"
          />
          {formErrors.label && (
            <p
              id="registration-question-label-error"
              role="alert"
              className="text-xs text-destructive"
            >
              {formErrors.label}
            </p>
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="registration-question-help">
            Help text (optional)
          </Label>
          <Input
            ref={helpTextRef}
            id="registration-question-help"
            value={helpText}
            maxLength={MAX_QUESTION_HELP_LENGTH}
            onChange={(event) => {
              setHelpText(event.target.value);
              setFormErrors((current) => ({ ...current, helpText: "" }));
            }}
            aria-invalid={Boolean(formErrors.helpText)}
            aria-describedby={
              formErrors.helpText ? "registration-question-help-error" : undefined
            }
            disabled={formDisabled}
            placeholder="Short guidance shown under the question"
          />
          {formErrors.helpText && (
            <p
              id="registration-question-help-error"
              role="alert"
              className="text-xs text-destructive"
            >
              {formErrors.helpText}
            </p>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="registration-question-type">Answer type</Label>
            <Select
              value={type}
              onValueChange={handleTypeChange}
              disabled={formDisabled || typeLocked}
            >
              <SelectTrigger id="registration-question-type" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REGISTRATION_QUESTION_TYPES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {questionTypeLabel(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {typeLocked && (
              <p className="text-xs text-muted-foreground">
                This question already has answers, so its type cannot be changed.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 self-start pt-6">
            <input
              id="registration-question-required"
              type="checkbox"
              checked={required}
              onChange={(event) => setRequired(event.target.checked)}
              disabled={formDisabled}
              className="h-4 w-4"
            />
            <Label htmlFor="registration-question-required">Required</Label>
          </div>
        </div>

        {questionHasOptions(type) && (
          <div className="grid gap-2">
            <Label htmlFor="registration-question-options">
              Options (one per line)
            </Label>
            <Textarea
              ref={optionsRef}
              id="registration-question-options"
              rows={4}
              value={optionsText}
              onChange={(event) => {
                setOptionsText(event.target.value);
                setFormErrors((current) => ({ ...current, options: "" }));
              }}
              aria-invalid={Boolean(formErrors.options)}
              aria-describedby={
                formErrors.options
                  ? "registration-question-options-error"
                  : "registration-question-options-help"
              }
              disabled={formDisabled}
            />
            <p
              id="registration-question-options-help"
              className="text-xs text-muted-foreground"
            >
              Add 2–20 options. Attendees see them in this order.
            </p>
            {formErrors.options && (
              <p
                id="registration-question-options-error"
                role="alert"
                className="text-xs text-destructive"
              >
                {formErrors.options}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            size="sm"
            className="gap-1"
            disabled={formDisabled || (!editingId && (atActiveLimit || atTotalLimit))}
          >
            {addQuestion.isLoading || updateQuestion.isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : editingId ? (
              <PencilLine className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {editingId ? "Save question" : "Add question"}
          </Button>
          {editingId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetEditor}
              disabled={formDisabled}
            >
              Cancel edit
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}