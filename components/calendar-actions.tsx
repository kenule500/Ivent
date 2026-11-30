import { CalendarPlus, Download, ExternalLink } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  calendarFileName,
  calendarPath,
  googleCalendarUrl,
  outlookCalendarUrl,
  type CalendarEvent,
} from "@/lib/calendar";
import { cn } from "@/lib/utils";

interface CalendarActionsProps {
  event: Partial<CalendarEvent>;
  className?: string;
}

/**
 * The three calendar actions (FR-003, FR-004, FR-005, NFR-003).
 *
 * Plain anchors only: the download is served by the route, the two links are
 * prefilled provider URLs, so this adds no client JavaScript of its own. Nothing
 * renders until the event carries the fields the links need.
 */
export default function CalendarActions({ event, className }: CalendarActionsProps) {
  if (!event.slug || !event.title || !event.startDate || !event.endDate) {
    return null;
  }

  const calendarEvent = event as CalendarEvent;
  const title = calendarEvent.title;
  const anchor = cn(buttonVariants({ variant: "outline", size: "sm" }), "h-11 gap-2");

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <a
        className={anchor}
        href={calendarPath(calendarEvent.slug)}
        download={calendarFileName(calendarEvent.slug)}
        aria-label={`Download ${title} calendar file (.ics)`}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Download .ics
      </a>
      <a
        className={anchor}
        href={googleCalendarUrl(calendarEvent)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Add ${title} to Google Calendar (opens in a new tab)`}
      >
        <CalendarPlus className="h-4 w-4" aria-hidden="true" />
        Google
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
      <a
        className={anchor}
        href={outlookCalendarUrl(calendarEvent)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Add ${title} to Outlook (opens in a new tab)`}
      >
        <CalendarPlus className="h-4 w-4" aria-hidden="true" />
        Outlook
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
    </div>
  );
}
