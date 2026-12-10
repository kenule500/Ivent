import Link from "next/link";
import { format } from "date-fns";
import { CalendarDays, ExternalLink, Mail, MapPin, Sparkles } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { VerifiedBadge } from "@/components/organizers/VerifiedBadge";
import type {
  PublicOrganizerEvent,
  PublicOrganizerProfile,
} from "@/lib/organizerProfile";

function EventGrid({
  events,
  empty,
}: {
  events: PublicOrganizerEvent[];
  empty: string;
}) {
  if (events.length === 0) {
    return (
      <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
        {empty}
      </div>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((event) => (
        <li key={event.slug}>
          <Link
            href={`/events/${event.slug}`}
            className="group block h-full rounded-xl border bg-card p-4 transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <Badge variant="outline">{event.category}</Badge>
              <CalendarDays aria-hidden="true" className="size-4 text-muted-foreground" />
            </div>
            <h3 className="line-clamp-2 font-semibold group-hover:text-primary">{event.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {format(new Date(event.startDate), "MMM d, yyyy · h:mm a")}
            </p>
            {event.city || event.country ? (
              <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin aria-hidden="true" className="size-3.5" />
                {[event.city, event.country].filter(Boolean).join(", ")}
              </p>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function OrganizerProfileView({ profile }: { profile: PublicOrganizerProfile }) {
  return (
    <article className="space-y-8">
      <Card>
        <CardContent className="flex flex-col gap-6 p-6 sm:flex-row sm:items-start">
          <Avatar className="size-20 shrink-0">
            {profile.logoUrl ? <AvatarImage src={profile.logoUrl} alt="" /> : null}
            <AvatarFallback className="text-2xl">
              {profile.displayName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight">{profile.displayName}</h1>
              {profile.isVerified ? <VerifiedBadge /> : null}
            </div>

            {profile.bio ? (
              <p className="max-w-3xl whitespace-pre-wrap text-muted-foreground">{profile.bio}</p>
            ) : null}

            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
              {profile.location ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin aria-hidden="true" className="size-4" />
                  {profile.location.city}, {profile.location.country}
                </span>
              ) : null}
              {profile.websiteUrl ? (
                <a
                  href={profile.websiteUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
                >
                  <ExternalLink aria-hidden="true" className="size-4" />
                  Website
                </a>
              ) : null}
              {profile.contactEmail ? (
                <a
                  href={`mailto:${profile.contactEmail}`}
                  className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
                >
                  <Mail aria-hidden="true" className="size-4" />
                  {profile.contactEmail}
                </a>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <section aria-labelledby="upcoming-events-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles aria-hidden="true" className="size-5 text-primary" />
          <h2 id="upcoming-events-heading" className="text-2xl font-bold">Upcoming events</h2>
        </div>
        <EventGrid
          events={profile.upcomingEvents}
          empty="This organizer has no upcoming events right now."
        />
      </section>

      <section aria-labelledby="past-events-heading" className="space-y-4">
        <h2 id="past-events-heading" className="text-2xl font-bold">Past events</h2>
        <EventGrid
          events={profile.pastEvents}
          empty="No past events to show yet."
        />
      </section>
    </article>
  );
}
