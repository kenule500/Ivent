import { QueryCtx, MutationCtx } from "./_generated/server";
import { Doc, Id } from "./_generated/dataModel";

export type EventRole = "owner" | "co_organizer" | "check_in";

export type EventCapability =
 | "view_dashboard"
 | "view_registrations"
 | "view_check_in_fields"
 | "check_in"
 | "cancel_registration"
 | "export_csv"
 | "view_team"
 | "manage_team"
 | "delete_event"
 | "edit_event"
 | "cancel_event";

export const EVENT_ACCESS_DENIED = "Event not found or access denied.";

const CAPABILITIES: Record<EventRole, readonly EventCapability[]> = {
 owner: [
 "view_dashboard",
 "view_registrations",
 "view_check_in_fields",
 "check_in",
 "cancel_registration",
 "export_csv",
 "view_team",
 "manage_team",
 "delete_event",
 "edit_event",
 "cancel_event",
 ],
 co_organizer: [
 "view_dashboard",
 "view_registrations",
 "view_check_in_fields",
 "check_in",
 "cancel_registration",
 "export_csv",
 "view_team",
 "edit_event",
 ],
 check_in: [
 "view_dashboard",
 "view_check_in_fields",
 "check_in",
 ],
};

export interface EventAccess {
 event: Doc<"events">;
 role: EventRole;
}

export function roleCan(role: EventRole, capability: EventCapability): boolean {
 return CAPABILITIES[role].includes(capability);
}

export function canViewFullAttendees(role: EventRole): boolean {
 return roleCan(role, "view_registrations");
}

/**
 * Resolve the caller's relationship to an event. Returns null for both a
 * missing event and a non-member so callers cannot distinguish the two.
 */
export async function resolveEventAccess(
 ctx: QueryCtx | MutationCtx,
 eventId: Id<"events">,
 user: Doc<"users">
): Promise<EventAccess | null> {
 const event = await ctx.db.get(eventId);
 if (!event) return null;

 if (event.organizerId === user._id) {
 return { event, role: "owner" };
 }

 const membership = await ctx.db
 .query("eventMembers")
 .withIndex("by_event_user", (q) =>
 q.eq("eventId", eventId).eq("userId", user._id)
 )
 .unique();

 if (!membership) return null;
 return { event, role: membership.role };
}

export async function requireEventAccess(
 ctx: QueryCtx | MutationCtx,
 eventId: Id<"events">,
 user: Doc<"users">
): Promise<EventAccess> {
 const access = await resolveEventAccess(ctx, eventId, user);
 if (!access) throw new Error(EVENT_ACCESS_DENIED);
 return access;
}

export async function requireEventCapability(
 ctx: QueryCtx | MutationCtx,
 eventId: Id<"events">,
 user: Doc<"users">,
 capability: EventCapability
): Promise<EventAccess> {
 const access = await requireEventAccess(ctx, eventId, user);
 if (!roleCan(access.role, capability)) {
 throw new Error(EVENT_ACCESS_DENIED);
 }
 return access;
}

export function requireOwner(access: EventAccess): EventAccess {
 if (access.role !== "owner") throw new Error(EVENT_ACCESS_DENIED);
 return access;
}
