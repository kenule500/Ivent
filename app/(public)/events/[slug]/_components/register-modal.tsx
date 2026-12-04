"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Ticket, CheckCircle } from "lucide-react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { toast } from "sonner";
import { useUser } from "@clerk/nextjs";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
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
import CalendarActions from "@/components/calendar-actions";
import { useAnnounce } from "@/components/a11y/live-region";
import { Id } from "@/convex/_generated/dataModel";
import { formatCurrency } from "@/lib/format";
import { resolveEventCurrency } from "@/lib/currency";
import {
  answerErrorId,
  answerFieldId,
  answerHelpId,
  MAX_LONG_ANSWER_LENGTH,
  MAX_SHORT_ANSWER_LENGTH,
  sortActiveQuestions,
  validateRegistrationAnswers,
  type PublicRegistrationQuestion,
  type RegistrationAnswer,
} from "@/lib/registrationQuestions";

interface RegisterModalProps {
  event: {
    _id: Id<"events">;
    title: string;
    ticketType: string;
    ticketPrice?: number;
    currency?: string;
    slug?: string;
    description?: string;
    startDate?: number;
    endDate?: number;
    timezone?: string;
    locationType?: "physical" | "online";
    venue?: string;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
  registrationQuestions?: PublicRegistrationQuestion[];
  } & Record<string, unknown>;
  isOpen: boolean;
  onClose: () => void;
}

type RegistrationWithEvent = FunctionReturnType<
  typeof api.registrations.getMyRegistrations
>[number];

export default function RegisterModal({ event, isOpen, onClose }: RegisterModalProps) {
  const router = useRouter();
  const { user } = useUser();
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const announce = useAnnounce();

  const attendeeName = user?.fullName ?? user?.username ?? "Guest";
  const attendeeEmail = user?.primaryEmailAddress?.emailAddress ?? "";
  const registrationQuestions = sortActiveQuestions(
    (event.registrationQuestions ?? []) as PublicRegistrationQuestion[]
  );
  const [answerValues, setAnswerValues] = useState<Record<string, string | string[]>>(
    () => {
      const initial: Record<string, string | string[]> = {};
      for (const question of registrationQuestions) {
        initial[question.questionId] = question.type === "checkbox" ? [] : "";
      }
      return initial;
    }
  );
  const [answerErrors, setAnswerErrors] = useState<Record<string, string>>({});

  // The ticket appears in My Tickets immediately: an optimistic entry is placed
  // in the cache the query reads, and Convex discards it on success or failure
  // (FR-004, AC-003). The entry is cast because a pending ticket has no server
  // identity yet — it never reaches the backend, and the ticket card tolerates
  // the placeholder id.
  const registerForEvent = useMutation(
    api.registrations.registerForEvent
  ).withOptimisticUpdate((localStore, args) => {
    const current = localStore.getQuery(api.registrations.getMyRegistrations);

    if (current === undefined) return;

    const alreadyRegistered = current.some(
      (registration) =>
        registration.eventId === args.eventId &&
        registration.status === "confirmed"
    );

    if (alreadyRegistered) return;

    const optimisticTicket = {
      _id: `optimistic-${args.eventId}` as Id<"registrations">,
      eventId: args.eventId,
      userId: "optimistic" as Id<"users">,
      attendeeName,
      attendeeEmail,
      qrCode: "pending",
      checkedIn: false,
      status: "confirmed",
      event,
    } as unknown as RegistrationWithEvent;

    localStore.setQuery(api.registrations.getMyRegistrations, {}, [
      optimisticTicket,
      ...current,
    ]);
  });

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    // Guard against a second submission from an impatient double tap or Enter
    // while the first request is still in flight (AC-002).
    if (isSubmitting) return;

    const answerPayload: RegistrationAnswer[] = registrationQuestions
      .map((question) => {
        const raw = answerValues[question.questionId];
        if (question.type === "checkbox") {
          return {
            questionId: question.questionId,
            values: Array.isArray(raw) ? raw : [],
          };
        }
        return {
          questionId: question.questionId,
          values: typeof raw === "string" && raw.trim().length > 0 ? [raw] : [],
        };
      })
      .filter((answer) => answer.values.length > 0);

    const answerValidation = validateRegistrationAnswers(
      registrationQuestions,
      answerPayload
    );
    if (!answerValidation.ok) {
      setAnswerErrors(answerValidation.errors);
      const firstQuestion = registrationQuestions.find(
        (question) => answerValidation.errors[question.questionId]
      );
      if (firstQuestion) {
        document.getElementById(answerFieldId(firstQuestion.questionId))?.focus();
      }
      announce("Please answer the highlighted questions.", "assertive");
      return;
    }
    setAnswerErrors({});

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await registerForEvent({
        eventId: event._id,
        ...(answerValidation.answers.length > 0
          ? { answers: answerValidation.answers }
          : {}),
      });

      setIsSuccess(true);
      toast.success("Registration successful! 🎉");
      announce("Registration confirmed. Your ticket is in My Tickets.");
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Registration failed. Please try again.";
      // Show the reason inline and announce it, so the failure is not a
      // transient toast that a screen reader never reaches (AC-004, AC-005).
      setErrorMessage(message);
      announce(`Registration failed. ${message}`, "assertive");
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewTicket = () => {
    router.push("/my-tickets");
    onClose();
  };

  // Success state
  if (isSuccess) {
    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-md">
          <div className="flex flex-col items-center text-center space-y-4 py-6">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
              <CheckCircle className="w-8 h-8 text-green-600" aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-2xl font-bold mb-2">
                You&apos;re All Set!
              </DialogTitle>
              <DialogDescription>
                Your registration is confirmed. Check your Tickets for event
                details and your QR code ticket.
              </DialogDescription>
            </div>
            <Separator />
            <div className="w-full space-y-2">
              <Button className="w-full gap-2" onClick={handleViewTicket}>
                <Ticket className="w-4 h-4" />
                View My Ticket
              </Button>
              <div className="pt-1">
                <p className="mb-2 text-xs text-muted-foreground">
                  Add it to your calendar
                </p>
                <CalendarActions event={event} className="justify-center" />
              </div>
              <Button variant="outline" className="w-full" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  // Registration form
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Register for Event</DialogTitle>
          <DialogDescription>
            Fill in your details to register for {event.title}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Event Summary */}
          <div className="bg-muted p-4 rounded-lg space-y-2">
            <p className="font-semibold">{event.title}</p>
            <p className="text-sm text-muted-foreground">
              {event.ticketType === "free" ? (
                "Free Event"
              ) : (
                <span>
                  Price:{" "}
                  {formatCurrency(event.ticketPrice, {
                    currency: resolveEventCurrency(event),
                  })}{" "}
                  <span className="text-xs">(Pay at venue)</span>
                </span>
              )}
            </p>
          </div>

          {/* Ticket holder (from the signed-in account) */}
          <div className="space-y-2">
            <p className="text-sm font-medium">Ticket holder</p>
            <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
              <p className="font-medium">{attendeeName}</p>
              {attendeeEmail && (
                <p className="text-muted-foreground">{attendeeEmail}</p>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Your ticket is issued to your signed-in account.
            </p>
          </div>

  {registrationQuestions.length > 0 && (
    <div className="space-y-4">
      <div className="space-y-1">
        <p className="text-sm font-medium">Registration questions</p>
        <p className="text-xs text-muted-foreground">
          Your answers are shared with the event organizer.
        </p>
      </div>
  
      {registrationQuestions.map((question) => {
        const rawValue = answerValues[question.questionId];
        const value = typeof rawValue === "string" ? rawValue : "";
        const values = Array.isArray(rawValue) ? rawValue : [];
        const error = answerErrors[question.questionId];
        const controlId = answerFieldId(question.questionId);
        const helpId = answerHelpId(question.questionId);
        const errorId = answerErrorId(question.questionId);
        const describedBy =
          [question.helpText ? helpId : null, error ? errorId : null]
            .filter(Boolean)
            .join(" ") || undefined;
  
        const clearError = () =>
          setAnswerErrors((current) => {
            if (!current[question.questionId]) return current;
            const next = { ...current };
            delete next[question.questionId];
            return next;
          });
  
        const updateText = (nextValue: string) => {
          setAnswerValues((current) => ({
            ...current,
            [question.questionId]: nextValue,
          }));
          clearError();
        };
  
        const toggleOption = (option: string, checked: boolean) => {
          setAnswerValues((current) => {
            const previous = Array.isArray(current[question.questionId])
              ? (current[question.questionId] as string[])
              : [];
            const next = checked
              ? [...previous, option]
              : previous.filter((item) => item !== option);
            return { ...current, [question.questionId]: next };
          });
          clearError();
        };
  
        if (question.type === "checkbox") {
          return (
            <fieldset
              key={question.questionId}
              id={controlId}
              tabIndex={-1}
              className="space-y-2 rounded-lg border p-3"
              aria-describedby={describedBy}
              aria-invalid={Boolean(error)}
            >
              <legend className="text-sm font-medium">
                {question.label}
                {question.required && (
                  <span className="ml-1 text-destructive" aria-hidden="true">
                    *
                  </span>
                )}
                {question.required && <span className="sr-only"> (required)</span>}
              </legend>
              {question.helpText && (
                <p id={helpId} className="text-xs text-muted-foreground">
                  {question.helpText}
                </p>
              )}
              <div className="space-y-2">
                {(question.options ?? []).map((option, index) => (
                  <label
                    key={option}
                    className="flex items-start gap-2 text-sm"
                  >
                    <input
                      id={`${controlId}-${index}`}
                      type="checkbox"
                      checked={values.includes(option)}
                      onChange={(event) => toggleOption(option, event.target.checked)}
                      className="mt-0.5 h-4 w-4"
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
              {error && (
                <p id={errorId} role="alert" className="text-xs text-destructive">
                  {error}
                </p>
              )}
            </fieldset>
          );
        }
  
        return (
          <div key={question.questionId} className="space-y-2">
            <Label htmlFor={controlId}>
              {question.label}
              {question.required && (
                <span className="ml-1 text-destructive" aria-hidden="true">
                  *
                </span>
              )}
              {question.required && <span className="sr-only"> (required)</span>}
            </Label>
  
            {question.type === "short_text" && (
              <Input
                id={controlId}
                value={value}
                maxLength={MAX_SHORT_ANSWER_LENGTH}
                onChange={(event) => updateText(event.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy}
              />
            )}
  
            {question.type === "long_text" && (
              <Textarea
                id={controlId}
                rows={3}
                value={value}
                maxLength={MAX_LONG_ANSWER_LENGTH}
                onChange={(event) => updateText(event.target.value)}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy}
              />
            )}
  
            {question.type === "single_select" && (
              <div className="space-y-1">
                <Select
                  value={value || undefined}
                  onValueChange={(nextValue) => updateText(nextValue as string)}
                >
                  <SelectTrigger
                    id={controlId}
                    className="w-full"
                    aria-invalid={Boolean(error)}
                    aria-describedby={describedBy}
                  >
                    <SelectValue placeholder="Choose an option" />
                  </SelectTrigger>
                  <SelectContent>
                    {(question.options ?? []).map((option) => (
                      <SelectItem key={option} value={option}>
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!question.required && value.length > 0 && (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline underline-offset-2"
                    onClick={() => updateText("")}
                  >
                    Clear answer
                  </button>
                )}
              </div>
            )}
  
            {question.helpText && (
              <p id={helpId} className="text-xs text-muted-foreground">
                {question.helpText}
              </p>
            )}
            {error && (
              <p id={errorId} role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </div>
        );
      })}
    </div>
  )}
  
{/* Terms */}
          <p className="text-xs text-muted-foreground">
            By registering, you agree to receive event updates and reminders via
            email.
          </p>

          {/* Inline, announced failure reason (AC-004, AC-005) */}
          {errorMessage && (
            <p role="alert" className="text-sm text-red-400">
              {errorMessage}
            </p>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="flex-1"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" className="flex-1 gap-2" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Registering...
                </>
              ) : (
                <>
                  <Ticket className="w-4 h-4" />
                  Register
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
