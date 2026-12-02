import { z } from "zod";

export const ASSIGNABLE_EVENT_ROLES = ["co_organizer", "check_in"] as const;

export type AssignableEventRole = (typeof ASSIGNABLE_EVENT_ROLES)[number];
export type EventTeamRole = "owner" | AssignableEventRole;

export const EVENT_ROLE_LABELS: Record<EventTeamRole, string> = {
 owner: "Owner",
 co_organizer: "Co-organizer",
 check_in: "Check-in staff",
};

export const EVENT_ROLE_DESCRIPTIONS: Record<AssignableEventRole, string> = {
 co_organizer:
 "Can manage attendees, check people in, cancel registrations, and export the attendee list. Cannot manage the team or delete the event.",
 check_in:
 "Can only see attendee names and check people in. Email addresses, revenue, exports, and team settings stay hidden.",
};

export const inviteFormSchema = z.object({
 email: z
 .string()
 .trim()
 .min(1, "Enter the person's email address.")
 .max(254, "Email address is too long.")
 .email("Enter a valid email address."),
 role: z.enum(ASSIGNABLE_EVENT_ROLES),
});

export type InviteFormValues = z.infer<typeof inviteFormSchema>;

export function eventRoleLabel(role: EventTeamRole): string {
 return EVENT_ROLE_LABELS[role];
}

export function isAssignableEventRole(
 value: string
): value is AssignableEventRole {
 return (ASSIGNABLE_EVENT_ROLES as readonly string[]).includes(value);
}
