"use client";

import { useState } from "react";
import { format } from "date-fns";
import { Loader2, PencilLine } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/convex/_generated/api";
import { useConvexMutation } from "@/hooks/useConvexQuery";
import type { Doc } from "@/convex/_generated/dataModel";
import { CATEGORIES } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { RegistrationQuestionsBuilder } from "./registration-questions-builder";

interface EventEditDialogProps {
  event: Doc<"events">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (result: { notified: number; pending: boolean }) => void;
  canEditQuestions?: boolean;
}

function toLocalInput(timestamp: number): string {
  return format(new Date(timestamp), "yyyy-MM-dd'T'HH:mm");
}

function localInputToMs(value: string): number | null {
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

/**
* Edit a published event (BP-009).
*
* Only fields an organizer can actually change are offered; the slug is shown for
* reference but never sent, so shared links keep working (FR-002).
*/
/**
 * Form state for one event. Keyed by the event id and open state, so reopening the
 * dialog always starts from the stored values without a reset effect.
 */
function useEventForm(event: Doc<"events">) {
 const [title, setTitle] = useState(event.title);
 const [description, setDescription] = useState(event.description);
 const [category, setCategory] = useState(event.category);
 const [startDate, setStartDate] = useState(toLocalInput(event.startDate));
 const [endDate, setEndDate] = useState(toLocalInput(event.endDate));
 const [locationType, setLocationType] = useState(event.locationType);
 const [venue, setVenue] = useState(event.venue ?? "");
 const [city, setCity] = useState(event.city ?? "");
 const [state, setState] = useState(event.state ?? "");
 const [country, setCountry] = useState(event.country ?? "");
 const [capacity, setCapacity] = useState(String(event.capacity));
 const [ticketType, setTicketType] = useState(event.ticketType);
 const [ticketPrice, setTicketPrice] = useState(
 event.ticketPrice !== undefined ? String(event.ticketPrice) : ""
 );

 return {
 title, setTitle,
 description, setDescription,
 category, setCategory,
 startDate, setStartDate,
 endDate, setEndDate,
 locationType, setLocationType,
 venue, setVenue,
 city, setCity,
 state, setState,
 country, setCountry,
 capacity, setCapacity,
 ticketType, setTicketType,
 ticketPrice, setTicketPrice,
 };
}

function EventEditForm({
 event,
 open,
 onOpenChange,
 onSaved,
  canEditQuestions = true,
}: {
 event: Doc<"events">;
 open: boolean;
 onOpenChange: (open: boolean) => void;
 onSaved?: (result: { notified: number; pending: boolean }) => void;
  canEditQuestions?: boolean;
}) {
 const { mutate: updateEvent, isLoading } = useConvexMutation(api.eventEditing.updateEvent);
 const {
 title, setTitle,
 description, setDescription,
 category, setCategory,
 startDate, setStartDate,
 endDate, setEndDate,
 locationType, setLocationType,
 venue, setVenue,
 city, setCity,
 state, setState,
 country, setCountry,
 capacity, setCapacity,
 ticketType, setTicketType,
 ticketPrice, setTicketPrice,
 } = useEventForm(event);

  const submit = async () => {
    const start = localInputToMs(startDate);
    const end = localInputToMs(endDate);

    if (title.trim().length < 5) {
      toast.error("Title must be at least 5 characters");
      return;
    }
    if (description.trim().length < 20) {
      toast.error("Description must be at least 20 characters");
      return;
    }
    if (start === null || end === null || end <= start) {
      toast.error("End date/time must be after start date/time");
      return;
    }

    const seats = Number(capacity);
    if (!Number.isInteger(seats) || seats < 1) {
      toast.error("Capacity must be at least 1");
      return;
    }

    try {
      const result = await updateEvent({
        eventId: event._id,
        title: title.trim(),
        description: description.trim(),
        category,
        tags: [category],
        startDate: start,
        endDate: end,
        locationType,
        venue: venue.trim() || undefined,
        city: locationType === "physical" ? city.trim() : undefined,
        state: locationType === "physical" ? state.trim() || undefined : undefined,
        country: locationType === "physical" ? country.trim() : undefined,
        capacity: seats,
        ticketType,
        ticketPrice:
          ticketType === "paid" && ticketPrice ? Number(ticketPrice) : undefined,
      });

      toast.success(
        result.notified > 0
          ? `Event updated. ${result.notified} attendee${result.notified === 1 ? "" : "s"} will be told about the new time.`
          : "Event updated"
      );
      onSaved?.({ notified: result.notified, pending: result.pending });
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the event");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PencilLine className="w-5 h-5" /> Edit event
          </DialogTitle>
          <DialogDescription>
            Attendees are emailed automatically when the date or time changes.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="edit-title">Title</Label>
            <Input id="edit-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="edit-description">Description</Label>
            <Textarea
              id="edit-description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Category</Label>
              <Select value={category} onValueChange={(value) => setCategory(value as string)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((item) => (
                    <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-capacity">Capacity</Label>
              <Input
                id="edit-capacity"
                type="number"
                min={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Cannot go below the number of confirmed registrations.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="edit-start">Starts</Label>
              <Input
                id="edit-start"
                type="datetime-local"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-end">Ends</Label>
              <Input
                id="edit-end"
                type="datetime-local"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label>Location</Label>
            <Select
              value={locationType}
              onValueChange={(value) => setLocationType(value as "physical" | "online")}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="physical">In person</SelectItem>
                <SelectItem value="online">Online</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {locationType === "physical" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="edit-venue">Venue</Label>
                <Input id="edit-venue" value={venue} onChange={(e) => setVenue(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-city">City</Label>
                <Input id="edit-city" value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-state">State / region</Label>
                <Input id="edit-state" value={state} onChange={(e) => setState(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-country">Country</Label>
                <Input id="edit-country" value={country} onChange={(e) => setCountry(e.target.value)} />
              </div>
            </div>
          ) : (
            <div className="grid gap-2">
              <Label htmlFor="edit-venue-online">Online link</Label>
              <Input
                id="edit-venue-online"
                value={venue}
                placeholder="https://meet.example.com/..."
                onChange={(e) => setVenue(e.target.value)}
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Ticket type</Label>
              <Select
                value={ticketType}
                onValueChange={(value) => setTicketType(value as "free" | "paid")}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {ticketType === "paid" && (
              <div className="grid gap-2">
                <Label htmlFor="edit-price">Ticket price ({event.currency ?? "USD"})</Label>
                <Input
                  id="edit-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={ticketPrice}
                  onChange={(e) => setTicketPrice(e.target.value)}
                />
              </div>
            )}
          </div>

            <RegistrationQuestionsBuilder eventId={event._id} disabled={!canEditQuestions} />

          <p className="text-xs text-muted-foreground">
            Sharing link stays the same: /events/{event.slug}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={isLoading}>
            {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Mount the form fresh each time the dialog opens (no reset effect). */
export function EventEditDialog({ event, open, onOpenChange, onSaved }: EventEditDialogProps) {
 return (
 <EventEditForm
 key={open ? "open" : "closed"}
 event={event}
 open={open}
 onOpenChange={onOpenChange}
 onSaved={onSaved}
 />
 );
}