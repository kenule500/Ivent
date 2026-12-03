import { v } from "convex/values";
import { secureQuery } from "./helpers";
import { readSettings, withDefaults } from "./platformData";
import { resolveEventCurrency } from "../lib/currency";
import { requireEventCapability, roleCan } from "./eventAccess";

// Get event with detailed stats for dashboard
export const getEventDashboard = secureQuery({
  args: { eventId: v.id("events") },
  handler: async (ctx, args) => {
    // ctx.user is already authenticated!

    // A single non-enumerating error covers missing events and non-members.
    const { event, role } = await requireEventCapability(
      ctx,
      args.eventId,
      ctx.user,
      "view_dashboard"
    );

    // Get all registrations for this event
    const registrations = await ctx.db
      .query("registrations")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    // Stats calculations
    const confirmedRegistrations = registrations.filter(
      (r) => r.status === "confirmed"
    );

    const totalRegistrations = confirmedRegistrations.length;

    const checkedInCount = confirmedRegistrations.filter(
      (r) => r.checkedIn
    ).length;

    const pendingCount = totalRegistrations - checkedInCount;

    // Calculate revenue based on total confirmed tickets sold
    let totalRevenue = 0;
    if (
      roleCan(role, "view_registrations") &&
      event.ticketType === "paid" &&
      event.ticketPrice
    ) {
      totalRevenue = totalRegistrations * event.ticketPrice;
    }

    const checkInRate =
      totalRegistrations > 0
        ? Math.round((checkedInCount / totalRegistrations) * 100)
        : 0;

    // Time calculations
    const now = Date.now();
    const timeUntilEvent = event.startDate - now;
    const hoursUntilEvent = Math.max(
      0,
      Math.floor(timeUntilEvent / (1000 * 60 * 60))
    );

    const today = new Date().setHours(0, 0, 0, 0);
    const startDay = new Date(event.startDate).setHours(0, 0, 0, 0);
    const endDay = new Date(event.endDate).setHours(0, 0, 0, 0);

    const isEventToday = today >= startDay && today <= endDay;
    const isEventPast = event.endDate < now;

    const settings = withDefaults(await readSettings(ctx));
    const currency = resolveEventCurrency(event, settings.defaultCurrency);

    return {
      event: { ...event, currency },
      viewerRole: role,
      permissions: {
        canViewRevenue: roleCan(role, "view_registrations"),
        canViewAttendees: roleCan(role, "view_registrations"),
        canViewTeam: roleCan(role, "view_team"),
        canManageTeam: roleCan(role, "manage_team"),
        canDeleteEvent: roleCan(role, "delete_event"),
 canEditEvent: roleCan(role, "edit_event"),
 canCancelEvent: roleCan(role, "cancel_event"),
        canExport: roleCan(role, "export_csv"),
      },
      stats: {
        currency,
        totalRegistrations,
        checkedInCount,
        pendingCount,
        capacity: event.capacity,
        checkInRate,
        totalRevenue,
        hoursUntilEvent,
        isEventToday,
        isEventPast,
      },
    };
  },
});


































// Get event with detailed stats for dashboard
// export const getEventDashboard = query({
//   args: { eventId: v.id("events") },
//   handler: async (ctx, args) => {
//     const identity = await ctx.auth.getUserIdentity();
//       if (!identity) throw new Error("Unauthenticated");

//     const user = await ctx.db
//       .query("users")
//       .withIndex("by_token", (q) =>
//         q.eq("tokenIdentifier", identity.tokenIdentifier)
//       )
//       .unique();

//     if (!user) {
//       throw new Error("User not found");
//     }

//     const event = await ctx.db.get(args.eventId);
//     if (!event) {
//       throw new Error("Event not found");
//     }

//     // Check if user is the organizer
//     if (event.organizerId !== user._id) {
//       throw new Error("You are not authorized to view this dashboard");
//     }

//     // Get all registrations
//     const registrations = await ctx.db
//       .query("registrations")
//       .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
//       .collect();

//     // Calculate stats
//     const totalRegistrations = registrations.filter(
//       (r) => r.status === "confirmed"
//     ).length;
//     const checkedInCount = registrations.filter(
//       (r) => r.checkedIn && r.status === "confirmed"
//     ).length;
//     const pendingCount = totalRegistrations - checkedInCount;

//     // Calculate revenue for paid events
//     let totalRevenue = 0;
//     if (event.ticketType === "paid" && event.ticketPrice) {
//       totalRevenue = checkedInCount * event.ticketPrice;
//     }

//     // Calculate check-in rate
//     const checkInRate =
//       totalRegistrations > 0
//         ? Math.round((checkedInCount / totalRegistrations) * 100)
//         : 0;

//     // Calculate time until event
//     const now = Date.now();
//     const timeUntilEvent = event.startDate - now;
//     const hoursUntilEvent = Math.max(
//       0,
//       Math.floor(timeUntilEvent / (1000 * 60 * 60))
//     );

//     const today = new Date().setHours(0, 0, 0, 0);
//     const startDay = new Date(event.startDate).setHours(0, 0, 0, 0);
//     const endDay = new Date(event.endDate).setHours(0, 0, 0, 0);
//     const isEventToday = today >= startDay && today <= endDay;
//     const isEventPast = event.endDate < now;

//     return {
//       event,
//       stats: {
//         totalRegistrations,
//         checkedInCount,
//         pendingCount,
//         capacity: event.capacity,
//         checkInRate,
//         totalRevenue,
//         hoursUntilEvent,
//         isEventToday,
//         isEventPast,
//       },
//     };
//   },
// });
