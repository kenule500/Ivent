import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/convex/_generated/api";
import { useConvexMutation } from "@/hooks/useConvexQuery";
import { format } from "date-fns";
import { CheckCircle, Circle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Id } from "@/convex/_generated/dataModel";
import {
  answerDisplayValue,
  orderQuestionsForDisplay,
  type RegistrationQuestion,
} from "@/lib/registrationQuestions";

/**
 * The attendee list is projected for check-in staff. Email is absent for that
 * role, so the card never assumes it can render contact details.
 */
export interface AttendeeListItem {
 _id: Id<"registrations">;
 _creationTime: number;
 eventId: Id<"events">;
 attendeeName: string;
 attendeeEmail?: string;
 qrCode: string;
 checkedIn: boolean;
 checkedInAt?: number;
 status: "confirmed" | "cancelled";
 registeredAt: number;
  answers?: Array<{ questionId: string; values: string[] }>;
}

// Attendee Card Component
export function AttendeeCard({
  registration,
  questions = [],
}: {
  registration: AttendeeListItem;
  questions?: RegistrationQuestion[];
}) {
  const { mutate: checkInAttendee, isLoading } = useConvexMutation(
    api.registrations.checkInAttendee
  );

  const answeredQuestions = orderQuestionsForDisplay(questions)
    .map((question) => ({
      question,
      value: answerDisplayValue(registration, question.questionId),
    }))
    .filter((entry) => entry.value !== undefined);

  const handleManualCheckIn = async () => {
    try {
      const result = await checkInAttendee({ qrCode: registration.qrCode });
      if (result.success) {
        toast.success("Attendee checked in successfully");
      } else {
        toast.error(result.message);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Failed to check in attendee";
      toast.error(errorMessage);
    }
  };

  return (
    <Card className="py-0">
      <CardContent className="p-4 flex items-start gap-4">
        <div
          className={`mt-1 p-2 rounded-full ${
            registration.checkedIn ? "bg-green-100" : "bg-gray-100"
          }`}
        >
          {registration.checkedIn ? (
            <CheckCircle className="w-5 h-5 text-green-600" />
          ) : (
            <Circle className="w-5 h-5 text-gray-400" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <h3 className="font-semibold mb-1">{registration.attendeeName}</h3>
          <p className="text-sm text-muted-foreground mb-2">
            {registration.attendeeEmail ?? ""}
          </p>
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span>
              {registration.checkedIn ? "⏰ Checked in" : "📅 Registered"}{" "}
              {registration.checkedIn && registration.checkedInAt
                ? format(registration.checkedInAt, "PPp")
                : format(registration.registeredAt, "PPp")}
            </span>
            <span className="font-mono">QR: {registration.qrCode}</span>
          </div>

        {answeredQuestions.length > 0 && (
          <dl className="mt-3 grid gap-1 rounded-md border bg-muted/20 p-2 text-xs">
            {answeredQuestions.map(({ question, value }) => (
              <div key={question.questionId} className="grid gap-0.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-2">
                <dt className="font-medium break-words">{question.label}</dt>
                <dd className="text-muted-foreground break-words">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        </div>

        {!registration.checkedIn && (
          <Button
            size="sm"
            variant="outline"
            onClick={handleManualCheckIn}
            disabled={isLoading}
            className="gap-2"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <CheckCircle className="w-4 h-4" />
                Check In
              </>
            )}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
