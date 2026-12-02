import React from 'react'
import { Card, CardContent } from './ui/card'
import { Doc, Id } from "@/convex/_generated/dataModel"
import { getCategoryIcon, getCategoryLabel } from '@/lib/data'
import { MapPin, Users, Calendar, Eye, QrCode, Trash2, X } from 'lucide-react'
import { format } from 'date-fns'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import Image from 'next/image'
import { eventRoleLabel } from '@/lib/event-team'

interface EventCardProps {
  event: Doc<"events"> & { viewerRole?: "owner" | "co_organizer" | "check_in" }
  onClick?: (e?: unknown) => void
  onDelete?: (id: Id<"events">) => void
  variant?: "grid" | "list"
  action?: "event" | "ticket" | null
  className?: string
}

export default function EventCard({
  event,
  onClick,
  onDelete,
  variant = "grid",
  action = null,
  className = "",
}: EventCardProps) {
  // A card with an onClick is a control, not a picture: it needs a role, a tab
  // stop, an accessible name, and Enter/Space activation (AC-001, T2.2).
  const interactiveProps = onClick
    ? {
        role: "button" as const,
        tabIndex: 0,
        "aria-label": `View ${event.title}`,
        onKeyDown: (keyEvent: React.KeyboardEvent) => {
          if (keyEvent.key === "Enter" || keyEvent.key === " ") {
            keyEvent.preventDefault();
            onClick(keyEvent);
          }
        },
      }
    : {};

  // List variant (compact horizontal layout)
  if (variant === "list") {
    return (
      <Card
        className={`py-0 group cursor-pointer hover:shadow-lg transition-all hover:border-purple-500/50 focus-visible:ring-2 focus-visible:ring-purple-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 ${className}`}
        onClick={onClick}
        {...interactiveProps}
      >
        <CardContent className="p-3 flex gap-3">
          {/* Event Image */}
          <div className="w-20 h-20 rounded-lg shrink-0 overflow-hidden relative">
            {event.coverImage ? (
              <Image
                src={event.coverImage}
                alt={event.title}
                fill
                className="object-cover"
              />
            ) : (
              <div
                className="absolute inset-0 flex items-center justify-center text-3xl"
                style={{ backgroundColor: event.themeColor || "#333333" }}
              >
                {getCategoryIcon(event.category)}
              </div>
            )}
          </div>

          {/* Event Details */}
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-sm mb-1 group-hover:text-purple-400 transition-colors line-clamp-2">
              {event.title}
            </h3>
            <p className="text-xs text-muted-foreground mb-1">
              {format(event.startDate, "EEE, dd MMM, HH:mm")}
            </p>
            <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
              <MapPin className="w-3 h-3" />
              <span className="line-clamp-1">
                {event.locationType === "online" ? "Online Event" : event.city}
              </span>
            </div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Users className="w-3 h-3" />
              <span>{event.registrationCount} attending</span>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Grid variant (updated with flex-col layout to make flex-1 fill space)
  return (
    <Card
      className={`overflow-hidden group pt-0 h-full flex flex-col justify-between focus-visible:ring-2 focus-visible:ring-purple-400 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 ${
        onClick ? "cursor-pointer hover:shadow-lg transition-all hover:border-purple-500/50" : ""
      } ${className}`}
      onClick={onClick}
      {...interactiveProps}
    >
      <div>
        <div className="relative h-48 overflow-hidden">
          {event.coverImage ? (
            <Image
              src={event.coverImage}
              alt={event.title}
              fill
              className="object-cover group-hover:scale-105 transition-transform"
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center text-4xl"
              style={{ backgroundColor: event.themeColor || "#333333" }}
            >
              {getCategoryIcon(event.category)}
            </div>
          )}
          <div className="absolute top-3 right-3">
            <Badge variant="secondary">
              {event.ticketType === "free" ? "Free" : "Paid"}
            </Badge>
          </div>
        </div>
      </div>

      {/* CardContent fills remaining space */}
      <CardContent className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div className="space-y-3">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline">
                {getCategoryIcon(event.category)} {getCategoryLabel(event.category)}
              </Badge>
              {event.viewerRole && (
                <Badge
                  variant={event.viewerRole === "owner" ? "secondary" : "outline"}
                >
                  {eventRoleLabel(event.viewerRole)}
                </Badge>
              )}
            </div>
            <h3 className="font-semibold text-lg line-clamp-2 group-hover:text-purple-400 transition-colors">
              {event.title}
            </h3>
          </div>

          <div className="space-y-2 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              <span>{format(event.startDate, "PPP")}</span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4" />
              <span className="line-clamp-1">
                {event.locationType === "online"
                  ? "Online Event"
                  : `${event.city}, ${event.state || event.country}`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4" />
              <span>
                {event.registrationCount} / {event.capacity} registered
              </span>
            </div>
          </div>
        </div>

        {/* Action buttons naturally pushed to bottom */}
        {action && (
          <div className="flex gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1 gap-2"
              onClick={(e) => {
                e.stopPropagation();
                onClick?.(e);
              }}
            >
              {action === "event" ? (
                <>
                  <Eye className="w-4 h-4" />
                  View
                </>
              ) : (
                <>
                  <QrCode className="w-4 h-4" />
                  Show Ticket
                </>
              )}
            </Button>

            {onDelete && (
              <Button
                variant="outline"
                size="sm"
                className="gap-2 text-red-500 hover:text-red-600 hover:bg-red-50"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(event._id);
                }}
              >
                {action === "event" ? (
                  <Trash2 className="w-4 h-4" />
                ) : (
                  <X className="w-4 h-4" />
                )}
                {action === "event" ? "Delete" : "Cancel"}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}