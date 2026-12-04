import { v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { MutationCtx, QueryCtx } from "./_generated/server";
import { secureMutation, secureQuery } from "./helpers";
import { requireEventCapability } from "./eventAccess";
import { isEventCancelled, isEventEnded } from "./eventEditing";
import { logAdminAction } from "./audit";
import {
  MAX_ACTIVE_REGISTRATION_QUESTIONS,
  MAX_TOTAL_REGISTRATION_QUESTIONS,
  sortActiveQuestions,
  sortArchivedQuestions,
  validateQuestionDraft,
  type RegistrationAnswer,
  type RegistrationQuestion,
  type RegistrationQuestionDraft,
} from "../lib/registrationQuestions";

type AuthedCtx = QueryCtx | MutationCtx;

const questionTypeValidator = v.union(
  v.literal("short_text"),
  v.literal("long_text"),
  v.literal("single_select"),
  v.literal("checkbox")
);

const draftValidator = {
  label: v.string(),
  helpText: v.optional(v.string()),
  type: questionTypeValidator,
  required: v.boolean(),
  options: v.optional(v.array(v.string())),
};

function questionsOf(event: Doc<"events">): RegistrationQuestion[] {
  return (event.registrationQuestions ?? []) as RegistrationQuestion[];
}

function answeredQuestionIdsFor(
  registrations: readonly Doc<"registrations">[]
): Set<string> {
  const answered = new Set<string>();
  for (const registration of registrations) {
    for (const answer of (registration.answers ?? []) as RegistrationAnswer[]) {
      if (answer.values.length > 0) answered.add(answer.questionId);
    }
  }
  return answered;
}

async function loadRegistrations(
  ctx: AuthedCtx,
  eventId: Id<"events">
): Promise<Doc<"registrations">[]> {
  return await ctx.db
    .query("registrations")
    .withIndex("by_event", (q) => q.eq("eventId", eventId))
    .collect();
}

async function loadEventForWrite(
  ctx: MutationCtx & { user: Doc<"users"> },
  eventId: Id<"events">
): Promise<Doc<"events">> {
  const { event } = await requireEventCapability(
    ctx,
    eventId,
    ctx.user,
    "edit_event"
  );
  if (isEventCancelled(event)) {
    throw new Error("This event has been cancelled");
  }
  if (isEventEnded(event)) {
    throw new Error("This event has already ended");
  }
  return event;
}

function compactActivePositions(
  questions: readonly RegistrationQuestion[]
): { questions: RegistrationQuestion[]; active: RegistrationQuestion[] } {
  const active = sortActiveQuestions(questions);
  const positions = new Map(
    active.map((question, index) => [question.questionId, index])
  );
  const normalized = questions.map((question) =>
    question.archivedAt === undefined && positions.has(question.questionId)
      ? { ...question, position: positions.get(question.questionId) ?? 0 }
      : question
  );
  return { questions: normalized, active: sortActiveQuestions(normalized) };
}

function findQuestion(
  event: Doc<"events">,
  questionId: string
): RegistrationQuestion | undefined {
  return questionsOf(event).find(
    (question) => question.questionId === questionId
  );
}

/** Build a stored definition without serializing undefined optional fields. */
function storedQuestion(
  questionId: string,
  question: RegistrationQuestionDraft,
  position: number
): RegistrationQuestion {
  const stored: RegistrationQuestion = {
    questionId,
    label: question.label,
    type: question.type,
    required: question.required,
    position,
  };
  if (question.helpText !== undefined) stored.helpText = question.helpText;
  if (question.options !== undefined) stored.options = question.options;
  return stored;
}

function auditQuestionChange(
  ctx: MutationCtx & { user: Doc<"users"> },
  event: Doc<"events">,
  operation: "add" | "update" | "reorder" | "archive" | "restore",
  metadata: Record<string, unknown>
) {
  return logAdminAction(
    ctx,
    ctx.user,
    "event.questions_updated",
    "event",
    event._id,
    event.title,
    {
      operation,
      activeCount: sortActiveQuestions(questionsOf(event)).length,
      totalCount: questionsOf(event).length,
      ...metadata,
    }
  );
}

// Organizer query: active and archived definitions, never attendee answers.
export const listForOrganizer = secureQuery({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    const { event } = await requireEventCapability(
      ctx,
      args.eventId,
      ctx.user,
      "edit_event"
    );
    const questions = questionsOf(event);
    const registrations = await loadRegistrations(ctx, args.eventId);
    const answered = answeredQuestionIdsFor(registrations);

    return {
      active: sortActiveQuestions(questions),
      archived: sortArchivedQuestions(questions),
      answeredQuestionIds: [...answered],
      activeCount: sortActiveQuestions(questions).length,
      totalCount: questions.length,
      limits: {
        active: MAX_ACTIVE_REGISTRATION_QUESTIONS,
        total: MAX_TOTAL_REGISTRATION_QUESTIONS,
      },
    };
  },
});

export const addQuestion = secureMutation({
  args: {
    eventId: v.id("events"),
    ...draftValidator,
  },
  rateLimitName: "registrationQuestionWrite",
  handler: async (ctx, args) => {
    const event = await loadEventForWrite(ctx, args.eventId);
    const existing = questionsOf(event);

    if (existing.length >= MAX_TOTAL_REGISTRATION_QUESTIONS) {
      throw new Error(
        `This event already has the maximum of ${MAX_TOTAL_REGISTRATION_QUESTIONS} questions, including archived ones.`
      );
    }
    if (
      sortActiveQuestions(existing).length >= MAX_ACTIVE_REGISTRATION_QUESTIONS
    ) {
      throw new Error(
        `This event already has the maximum of ${MAX_ACTIVE_REGISTRATION_QUESTIONS} active questions.`
      );
    }

    const draft: RegistrationQuestionDraft = {
      label: args.label,
      helpText: args.helpText,
      type: args.type,
      required: args.required,
      options: args.options,
    };
    const validation = validateQuestionDraft(draft, existing);
    if (!validation.ok) {
      throw new Error(
        Object.values(validation.errors)[0] ?? "Question configuration is invalid."
      );
    }

    const activeCount = sortActiveQuestions(existing).length;
    const question = storedQuestion(
      crypto.randomUUID(),
      validation.question,
      activeCount
    );

    const next = [...existing, question];
    await ctx.db.patch(args.eventId, { registrationQuestions: next });
    await auditQuestionChange(ctx, { ...event, registrationQuestions: next }, "add", {
      questionId: question.questionId,
    });

    return question;
  },
});

export const updateQuestion = secureMutation({
  args: {
    eventId: v.id("events"),
    questionId: v.string(),
    ...draftValidator,
  },
  rateLimitName: "registrationQuestionWrite",
  handler: async (ctx, args) => {
    const event = await loadEventForWrite(ctx, args.eventId);
    const existing = questionsOf(event);
    const current = findQuestion(event, args.questionId);

    if (!current) throw new Error("Question not found");
    if (current.archivedAt !== undefined) {
      throw new Error("Restore this question before editing it.");
    }

    const draft: RegistrationQuestionDraft = {
      label: args.label,
      helpText: args.helpText,
      type: args.type,
      required: args.required,
      options: args.options,
    };
    const validation = validateQuestionDraft(
      draft,
      existing,
      args.questionId
    );
    if (!validation.ok) {
      throw new Error(
        Object.values(validation.errors)[0] ?? "Question configuration is invalid."
      );
    }

    if (validation.question.type !== current.type) {
      const registrations = await loadRegistrations(ctx, args.eventId);
      const hasAnswers = registrations.some((registration) =>
        (registration.answers ?? []).some(
          (answer) =>
            answer.questionId === args.questionId && answer.values.length > 0
        )
      );
      if (hasAnswers) {
        throw new Error(
          "This question already has answers. Its type cannot be changed."
        );
      }
    }

    const updated = storedQuestion(
      current.questionId,
      validation.question,
      current.position
    );
    const next = existing.map((question) =>
      question.questionId === args.questionId ? updated : question
    );

    await ctx.db.patch(args.eventId, { registrationQuestions: next });
    await auditQuestionChange(ctx, { ...event, registrationQuestions: next }, "update", {
      questionId: updated.questionId,
    });

    return updated;
  },
});

export const reorderQuestions = secureMutation({
  args: {
    eventId: v.id("events"),
    questionIds: v.array(v.string()),
  },
  rateLimitName: "registrationQuestionWrite",
  handler: async (ctx, args) => {
    const event = await loadEventForWrite(ctx, args.eventId);
    const existing = questionsOf(event);
    const active = sortActiveQuestions(existing);

    const requested = args.questionIds;
    if (requested.length !== active.length) {
      throw new Error("The reordered list must include every active question.");
    }
    if (new Set(requested).size !== requested.length) {
      throw new Error("The reordered list contains a duplicate question.");
    }

    const activeIds = new Set(active.map((question) => question.questionId));
    for (const questionId of requested) {
      if (!activeIds.has(questionId)) {
        throw new Error("The reordered list contains an unknown question.");
      }
    }

    const positions = new Map(
      requested.map((questionId, position) => [questionId, position])
    );
    const next = existing.map((question) =>
      question.archivedAt === undefined
        ? { ...question, position: positions.get(question.questionId) ?? 0 }
        : question
    );

    await ctx.db.patch(args.eventId, { registrationQuestions: next });
    await auditQuestionChange(ctx, { ...event, registrationQuestions: next }, "reorder", {});

    return { questionIds: requested };
  },
});

export const archiveQuestion = secureMutation({
  args: {
    eventId: v.id("events"),
    questionId: v.string(),
  },
  rateLimitName: "registrationQuestionWrite",
  handler: async (ctx, args) => {
    const event = await loadEventForWrite(ctx, args.eventId);
    const existing = questionsOf(event);
    const current = findQuestion(event, args.questionId);

    if (!current) throw new Error("Question not found");
    if (current.archivedAt !== undefined) {
      throw new Error("Question is already archived");
    }

    const archived: RegistrationQuestion = {
      ...current,
      archivedAt: Date.now(),
    };
    const withArchived = existing.map((question) =>
      question.questionId === args.questionId ? archived : question
    );
    const { questions: next } = compactActivePositions(withArchived);

    await ctx.db.patch(args.eventId, { registrationQuestions: next });
    await auditQuestionChange(ctx, { ...event, registrationQuestions: next }, "archive", {
      questionId: archived.questionId,
    });

    return archived;
  },
});

export const restoreQuestion = secureMutation({
  args: {
    eventId: v.id("events"),
    questionId: v.string(),
  },
  rateLimitName: "registrationQuestionWrite",
  handler: async (ctx, args) => {
    const event = await loadEventForWrite(ctx, args.eventId);
    const existing = questionsOf(event);
    const current = findQuestion(event, args.questionId);

    if (!current) throw new Error("Question not found");
    if (current.archivedAt === undefined) {
      throw new Error("Question is not archived");
    }

    const activeCount = sortActiveQuestions(existing).length;
    if (activeCount >= MAX_ACTIVE_REGISTRATION_QUESTIONS) {
      throw new Error(
        `Archive another question first. At most ${MAX_ACTIVE_REGISTRATION_QUESTIONS} questions can be active.`
      );
    }

    const restored: RegistrationQuestion = {
      questionId: current.questionId,
      label: current.label,
      type: current.type,
      required: current.required,
      position: activeCount,
    };
    if (current.helpText !== undefined) restored.helpText = current.helpText;
    if (current.options !== undefined) restored.options = current.options;
    const withRestored = existing.map((question) =>
      question.questionId === args.questionId ? restored : question
    );
    const { questions: next } = compactActivePositions(withRestored);

    await ctx.db.patch(args.eventId, { registrationQuestions: next });
    await auditQuestionChange(ctx, { ...event, registrationQuestions: next }, "restore", {
      questionId: restored.questionId,
    });

    const saved = next.find(
      (question) => question.questionId === args.questionId
    );
    return saved ?? restored;
  },
});
