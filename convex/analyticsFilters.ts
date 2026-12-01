import { v } from "convex/values";
import { QueryCtx } from "./_generated/server";
import { Doc } from "./_generated/dataModel";
import { resolveEventCurrency } from "../lib/currency";

/**
 * The single analytics filter contract (FR-011, FR-017).
 *
 * Every analytics chart, comparison, and export resolves its data through
 * `resolveAnalyticsScope` so one filter set cannot mean two different things.
 */

export const analyticsFilterValidator = v.object({
  start: v.number(),
  end: v.number(),
  categories: v.optional(v.array(v.string())),
  countries: v.optional(v.array(v.string())),
  cities: v.optional(v.array(v.string())),
  ticketTypes: v.optional(
    v.array(v.union(v.literal("free"), v.literal("paid")))
  ),
  organizerId: v.optional(v.id("users")),
  registrationStatus: v.optional(
    v.union(v.literal("confirmed"), v.literal("cancelled"))
  ),
  checkIn: v.optional(
    v.union(v.literal("checked_in"), v.literal("not_checked_in"))
  ),
  timezone: v.optional(v.string()),
});

export type AnalyticsFilterArgs = {
  start: number;
  end: number;
  categories?: string[];
  countries?: string[];
  cities?: string[];
  ticketTypes?: ("free" | "paid")[];
  organizerId?: Doc<"users">["_id"];
  registrationStatus?: "confirmed" | "cancelled";
  checkIn?: "checked_in" | "not_checked_in";
  timezone?: string;
};

export const MAX_RANGE_DAYS = 730;
export const MAX_SCOPE_EVENTS = 20_000;
export const MAX_SCOPE_REGISTRATIONS = 50_000;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AppliedFilters {
  start: number;
  end: number;
  categories: string[];
  countries: string[];
  cities: string[];
  ticketTypes: ("free" | "paid")[];
  organizerId: string | null;
  registrationStatus: "confirmed" | "cancelled" | null;
  checkIn: "checked_in" | "not_checked_in" | null;
  timezone: string;
}

export interface AnalyticsScope {
  events: Doc<"events">[];
  registrations: Doc<"registrations">[];
  users: Doc<"users">[];
  appliedFilters: AppliedFilters;
  rowCounts: {
    events: number;
    registrations: number;
    users: number;
    truncated: boolean;
  };
  timezone: string;
}

/** Read the platform timezone, falling back to UTC before the document exists. */
export async function getPlatformTimezone(ctx: QueryCtx) {
  const settings = await ctx.db
    .query("platformSettings")
    .withIndex("by_key", (q) => q.eq("key", "global"))
    .unique();
  return settings?.defaultTimezone || "UTC";
}

function validateWindow(start: number, end: number) {
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    throw new Error("Invalid date range");
  }
  if (start > end) {
    throw new Error("The start date must be on or before the end date");
  }
  if ((end - start) / DAY_MS > MAX_RANGE_DAYS) {
    throw new Error(`Ranges are limited to ${MAX_RANGE_DAYS} days`);
  }
}

function matchesEventFilters(
  event: Doc<"events">,
  filters: AnalyticsFilterArgs
) {
  if (
    filters.categories?.length &&
    !filters.categories.includes(event.category)
  ) {
    return false;
  }

  if (filters.countries?.length) {
    const country = event.country?.trim();
    if (!country || !filters.countries.includes(country)) return false;
  }

  if (filters.cities?.length) {
    const city = event.city?.trim();
    if (!city || !filters.cities.includes(city)) return false;
  }

  if (filters.ticketTypes?.length && !filters.ticketTypes.includes(event.ticketType)) {
    return false;
  }

  if (filters.organizerId && event.organizerId !== filters.organizerId) {
    return false;
  }

  return true;
}

/**
 * Resolve the filtered event, registration, and user sets once per handler.
 * Index ranges narrow each collection; in-memory filtering only runs on the
 * narrowed set. No call ever collects a whole table (FR-042, NFR-008).
 */
export async function resolveAnalyticsScope(
  ctx: QueryCtx,
  filters: AnalyticsFilterArgs
): Promise<AnalyticsScope> {
  validateWindow(filters.start, filters.end);

  const timezone = filters.timezone || (await getPlatformTimezone(ctx));

  // Events: a single category can use by_category, otherwise the startDate range.
  const singleCategory =
    filters.categories && filters.categories.length === 1 ? filters.categories[0] : null;

  const rawEvents = singleCategory
    ? await ctx.db
        .query("events")
        .withIndex("by_category", (q) => q.eq("category", singleCategory))
        .take(MAX_SCOPE_EVENTS)
    : await ctx.db
        .query("events")
        .withIndex("by_startDate", (q) =>
          q.gte("startDate", filters.start).lte("startDate", filters.end)
        )
        .take(MAX_SCOPE_EVENTS);

  const events = rawEvents.filter((event) => matchesEventFilters(event, filters));
  const eventIds = new Set(events.map((event) => event._id));

  // Registrations: by_registeredAt for the window, then narrow to the event set.
  const registrationCandidates = await ctx.db
    .query("registrations")
    .withIndex("by_registeredAt", (q) =>
      q.gte("registeredAt", filters.start).lte("registeredAt", filters.end)
    )
    .take(MAX_SCOPE_REGISTRATIONS);

  const registrations = registrationCandidates.filter((registration) => {
    if (!eventIds.has(registration.eventId)) return false;
    if (
      filters.registrationStatus &&
      registration.status !== filters.registrationStatus
    ) {
      return false;
    }
    if (filters.checkIn === "checked_in" && !registration.checkedIn) return false;
    if (filters.checkIn === "not_checked_in" && registration.checkedIn) return false;
    return true;
  });

  // Users are bounded to the window for growth series.
  const users = await ctx.db
    .query("users")
    .withIndex("by_createdAt", (q) =>
      q.gte("createdAt", filters.start).lte("createdAt", filters.end)
    )
    .take(MAX_SCOPE_EVENTS);

  return {
    events,
    registrations,
    users,
    timezone,
    appliedFilters: {
      start: filters.start,
      end: filters.end,
      categories: filters.categories ?? [],
      countries: filters.countries ?? [],
      cities: filters.cities ?? [],
      ticketTypes: filters.ticketTypes ?? [],
      organizerId: filters.organizerId ?? null,
      registrationStatus: filters.registrationStatus ?? null,
      checkIn: filters.checkIn ?? null,
      timezone,
    },
    rowCounts: {
      events: events.length,
      registrations: registrations.length,
      users: users.length,
      truncated:
        rawEvents.length >= MAX_SCOPE_EVENTS ||
        registrationCandidates.length >= MAX_SCOPE_REGISTRATIONS,
    },
  };
}

/** Offset in ms between the given timezone and UTC at that instant. */
export function timezoneOffsetMs(timestamp: number, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(timestamp));

  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);

  const asUtc = Date.UTC(
    lookup("year"),
    lookup("month") - 1,
    lookup("day"),
    lookup("hour") % 24,
    lookup("minute"),
    lookup("second")
  );

  return asUtc - timestamp;
}

/** Inclusive start and exclusive end of the local day containing `timestamp`. */
export function timezoneDayBounds(timestamp: number, timezone: string) {
  const offset = timezoneOffsetMs(timestamp, timezone);
  const start = Math.floor((timestamp + offset) / DAY_MS) * DAY_MS - offset;
  return { start, end: start + DAY_MS };
}

/** `yyyy-MM-dd` for a timestamp in the given timezone (never toISOString). */
export function dayKeyFor(timestamp: number, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(timestamp));
  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${lookup("year")}-${lookup("month")}-${lookup("day")}`;
}

/**
 * Ordered day keys covering a window in the platform timezone.
 * The loop is bounded by MAX_RANGE_DAYS at the call site.
 */
export function dayKeysBetween(start: number, end: number, timezone: string) {
  const keys: string[] = [];
  const first = timezoneDayBounds(start, timezone).start;

  for (let cursor = first; cursor <= end; cursor += DAY_MS) {
    const key = dayKeyFor(cursor, timezone);
    if (!keys.includes(key)) keys.push(key);
    if (keys.length > MAX_RANGE_DAYS + 2) break;
  }

  return keys;
}

/** Local weekday (0 = Sunday) and hour in the platform timezone. */
export function localWeekdayHour(timestamp: number, timezone: string) {
  const date = new Date(timestamp);
  const weekdayPart = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
  }).format(date);
  const hourPart = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    hour12: false,
  }).format(date);

  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    weekday: Math.max(weekdays.indexOf(weekdayPart), 0),
    hour: Number(hourPart) % 24,
  };
}

export interface CurrencyRevenue {
  currency: string;
  amount: number;
}

/**
 * Revenue grouped by the currency each event is priced in (FR-006).
 *
 * There is deliberately no single total: adding USD and NGN produces a number
 * that means nothing, so callers receive one bucket per currency.
 */
export function estimateRevenueByCurrency(
  events: Doc<"events">[],
  registrations: Doc<"registrations">[],
  defaultCurrency: string
): CurrencyRevenue[] {
  const currencyByEvent = new Map(
    events.map((event) => [event._id, resolveEventCurrency(event, defaultCurrency)])
  );
  const priceByEvent = new Map(
    events.map((event) => [
      event._id,
      event.ticketType === "paid" ? event.ticketPrice ?? 0 : 0,
    ])
  );

  const totals = new Map<string, number>();
  for (const registration of registrations) {
    const currency =
      currencyByEvent.get(registration.eventId) ?? defaultCurrency;
    const amount = priceByEvent.get(registration.eventId) ?? 0;
    totals.set(currency, (totals.get(currency) ?? 0) + amount);
  }

  return [...totals.entries()]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}
