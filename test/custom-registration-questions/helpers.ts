import { createConvexTest, identityFor, type TestDb } from "../helpers/convex";
import { seedEvent, seedUser } from "../helpers/seed";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import type {
  RegistrationAnswer,
  RegistrationQuestion,
  RegistrationQuestionDraft,
} from "../../lib/registrationQuestions";

export type EventOverrides = Partial<Omit<Doc<"events">, "_id" | "_creationTime">>;

let questionSequence = 0;

export function makeQuestion(
  overrides: Partial<RegistrationQuestion> = {}
): RegistrationQuestion {
  questionSequence += 1;
  return {
    questionId: `question-${questionSequence}`,
    label: `Registration question ${questionSequence}`,
    type: "short_text",
    required: false,
    position: questionSequence - 1,
    ...overrides,
  };
}

export function makeQuestionDraft(
  overrides: Partial<RegistrationQuestionDraft> = {}
): RegistrationQuestionDraft {
  return {
    label: "Dietary requirements",
    type: "short_text",
    required: false,
    ...overrides,
  };
}

export function makeAnswer(
  questionId: string,
  values: string[] = ["Vegan"]
): RegistrationAnswer {
  return { questionId, values };
}

export async function setupEvent(
  options: {
    organizerRole?: "user" | "admin" | "super_admin";
    questions?: RegistrationQuestion[];
    event?: EventOverrides;
  } = {}
): Promise<{
  t: TestDb;
  organizer: ReturnType<typeof identityFor>;
  organizerId: Id<"users">;
  eventId: Id<"events">;
}> {
  const t = createConvexTest();
  const organizer = identityFor(
    "token|organizer-custom-questions",
    "Organizer",
    "organizer@example.com"
  );
  let organizerId!: Id<"users">;
  let eventId!: Id<"events">;

  await t.run(async (ctx) => {
    organizerId = await seedUser(ctx, {
      tokenIdentifier: organizer.tokenIdentifier,
      name: organizer.name,
      email: organizer.email,
      role: options.organizerRole ?? "user",
    });

    const eventOverrides: EventOverrides = { ...(options.event ?? {}) };
    if (options.questions !== undefined) {
      eventOverrides.registrationQuestions = options.questions;
    }
    eventId = await seedEvent(ctx, organizerId, eventOverrides);
  });

  return { t, organizer, organizerId, eventId };
}

export async function setupAttendee(
  t: TestDb,
  overrides: {
    name?: string;
    email?: string;
    tokenIdentifier?: string;
    role?: "user" | "admin" | "super_admin";
  } = {}
): Promise<{ userId: Id<"users">; identity: ReturnType<typeof identityFor> }> {
  const name = overrides.name ?? "Attendee";
  const email = overrides.email ?? "attendee@example.com";
  const identity = identityFor(
    overrides.tokenIdentifier ?? "token|attendee-custom-questions",
    name,
    email
  );
  let userId!: Id<"users">;

  await t.run(async (ctx) => {
    userId = await seedUser(ctx, {
      tokenIdentifier: identity.tokenIdentifier,
      name,
      email,
      role: overrides.role ?? "user",
    });
  });

  return { userId, identity };
}
