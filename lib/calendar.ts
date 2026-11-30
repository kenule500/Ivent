/**
 * Calendar artifacts for an event (BP-002).
 *
 * Pure module: no Convex, no React, no environment reads. The ICS route and the
 * two UI surfaces all call these functions so the download, the Google link, and
 * the Outlook link can never describe different times.
 *
 * Times are written in UTC. RFC 5545 lets a producer use TZID, but a TZID without
 * a VTIMEZONE block is treated as floating local time by several clients, which
 * is the exact bug this feature removes. A UTC instant is unambiguous everywhere;
 * the event zone still appears in X-WR-TIMEZONE, the human "When" line, and the
 * Google ctz parameter.
 */

export interface CalendarEvent {
  slug: string;
  title: string;
  description?: string;
  startDate: number;
  endDate: number;
  timezone?: string;
  locationType?: "physical" | "online";
  venue?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  /** Absolute event page URL; the ICS includes it for online events. */
  url?: string;
}

const MAX_LINE_OCTETS = 75;
const encoder = new TextEncoder();

/** A stored zone we can format with, or UTC when it is missing or invalid. */
export function safeTimeZone(timeZone?: string): string {
  if (!timeZone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone }).format(new Date());
    return timeZone;
  } catch {
    return "UTC";
  }
}

function pad(value: number, width = 2): string {
  return String(value).padStart(width, "0");
}

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function zonedParts(date: Date, timeZone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const read = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
}

/** Offset, in minutes, that the zone has at this instant (positive east). */
export function timeZoneOffsetMinutes(date: Date, timeZone: string): number {
  const zone = safeTimeZone(timeZone);
  const parts = zonedParts(date, zone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  return Math.round((asUtc - date.getTime()) / 60_000);
}

/** `YYYYMMDDTHHMMSSZ` - an absolute UTC instant. */
export function formatIcsDate(date: Date): string {
  const value = new Date(date);
  return (
    `${value.getUTCFullYear()}${pad(value.getUTCMonth() + 1)}${pad(value.getUTCDate())}` +
    `T${pad(value.getUTCHours())}${pad(value.getUTCMinutes())}${pad(value.getUTCSeconds())}Z`
  );
}

function formatWallClock(date: Date, timeZone: string): string {
  const parts = zonedParts(date, safeTimeZone(timeZone));
  return `${pad(parts.hour)}:${pad(parts.minute)}`;
}

/** "Monday 1 June 2026, 10:00 - 11:30 (Africa/Lagos)", in the event zone. */
export function formatEventTimeRange(event: CalendarEvent): string {
  const zone = safeTimeZone(event.timezone);
  const day = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: zone,
  }).format(new Date(event.startDate));
  return `${day}, ${formatWallClock(new Date(event.startDate), zone)} - ${formatWallClock(
    new Date(event.endDate),
    zone
  )} (${zone})`;
}

/** RFC 5545 TEXT escaping: backslash, semicolon, comma, and line breaks. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/**
 * Fold one content line at 75 octets. Continuation lines start with one space,
 * which counts toward the limit, and no multi-byte character is split.
 */
export function foldIcsLine(line: string): string {
  const chunks: string[] = [];
  let current = "";
  let octets = 0;
  let limit = MAX_LINE_OCTETS;

  for (const character of line) {
    const size = encoder.encode(character).length;
    if (octets + size > limit) {
      chunks.push(current);
      current = " ";
      octets = 1;
      limit = MAX_LINE_OCTETS;
    }
    current += character;
    octets += size;
  }
  chunks.push(current);
  return chunks.join("\r\n");
}

function contentLine(line: string): string {
  return foldIcsLine(line);
}

function nonEmpty(values: Array<string | undefined>): string[] {
  return values.filter((value): value is string => Boolean(value && value.trim()));
}

/** Human place for the calendar entry; never invents an address. */
export function calendarLocation(event: CalendarEvent): string {
  if (event.locationType === "online") return "Online";
  const parts = nonEmpty([event.venue, event.address, event.city, event.state, event.country]);
  return parts.length > 0 ? parts.join(", ") : "Location to be announced";
}

function calendarDescription(event: CalendarEvent): string {
  const lines = nonEmpty([event.description?.trim() ?? ""]);
  lines.push(`When: ${formatEventTimeRange(event)}`);
  if (event.locationType === "online") {
    lines.push(event.url ? `Join online: ${event.url}` : "Online event");
  }
  return lines.join("\n\n");
}

/**
 * Serialize a single-event VCALENDAR. `now` is injectable so a test can pin
 * DTSTAMP without freezing the clock.
 */
export function buildIcs(event: CalendarEvent, options: { now?: Date } = {}): string {
  const now = options.now ?? new Date();
  const zone = safeTimeZone(event.timezone);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ivent//Add to Calendar v1//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-TIMEZONE:${zone}`,
    "BEGIN:VEVENT",
    `UID:${event.slug}@ivent.app`,
    `DTSTAMP:${formatIcsDate(now)}`,
    `DTSTART:${formatIcsDate(new Date(event.startDate))}`,
    `DTEND:${formatIcsDate(new Date(event.endDate))}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(calendarDescription(event))}`,
    `LOCATION:${escapeIcsText(calendarLocation(event))}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.map(contentLine).join("\r\n")}\r\n`;
}

/** Safe attachment name: the slug cannot break out of the quotes. */
export function calendarFileName(slug: string): string {
  const safe = slug.replace(/[^a-zA-Z0-9._-]/g, "-").replace(/^-+|-+$/g, "");
  return `${safe || "event"}.ics`;
}

function linkTitle(event: CalendarEvent): string {
  return event.title.replace(/\s+/g, " ").trim();
}

function linkDetails(event: CalendarEvent): string {
  const text = (event.description ?? "").replace(/\s+/g, " ").trim();
  return text.length > 700 ? `${text.slice(0, 699)}…` : text;
}

/** Google Calendar "create event" template URL. */
export function googleCalendarUrl(event: CalendarEvent): string {
  const zone = safeTimeZone(event.timezone);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: linkTitle(event),
    dates: `${formatIcsDate(new Date(event.startDate))}/${formatIcsDate(new Date(event.endDate))}`,
    details: linkDetails(event),
    location: calendarLocation(event),
    ctz: zone,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function outlookDate(date: number): string {
  return new Date(date).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Outlook web "compose" deeplink. */
export function outlookCalendarUrl(event: CalendarEvent): string {
  const params = new URLSearchParams({
    subject: linkTitle(event),
    startdt: outlookDate(event.startDate),
    enddt: outlookDate(event.endDate),
    body: linkDetails(event),
    location: calendarLocation(event),
  });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}

/** Path used by the download anchor and the route. */
export function calendarPath(slug: string): string {
  return `/api/events/${encodeURIComponent(slug)}/calendar.ics`;
}
