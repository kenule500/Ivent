import { describe, expect, test } from "vitest";

import {
  buildIcs,
  calendarFileName,
  calendarLocation,
  formatEventTimeRange,
  googleCalendarUrl,
  outlookCalendarUrl,
  timeZoneOffsetMinutes,
  type CalendarEvent,
} from "@/lib/calendar";

const encoder = new TextEncoder();

const summit: CalendarEvent = {
  slug: "lagos-tech-summit",
  title: "Lagos Tech Summit, 2026",
  description: "A day of talks.\nBring ID; arrive early.",
  startDate: Date.UTC(2026, 5, 1, 8, 0, 0),
  endDate: Date.UTC(2026, 5, 1, 11, 30, 0),
  timezone: "Africa/Lagos",
  locationType: "physical",
  venue: "Landmark Centre",
  address: "Water Corporation Rd",
  city: "Lagos",
  state: "Lagos",
  country: "Nigeria",
};

function unfold(ics: string): string[] {
  return ics.replace(/\r\n[ \t]/g, "").split("\r\n").filter(Boolean);
}

function property(ics: string, name: string): string | undefined {
  const line = unfold(ics).find((entry) => entry.startsWith(`${name}:`) || entry.startsWith(`${name};`));
  return line?.slice(line.indexOf(":") + 1);
}

function unescapeIcs(value: string): string {
  let out = "";
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character !== "\\") {
      out += character;
      continue;
    }
    const next = value[index + 1];
    out += next === "n" || next === "N" ? "\n" : next;
    index += 1;
  }
  return out;
}

describe("AC-002: the ICS carries the event instant and fields", () => {
  const ics = buildIcs(summit, { now: new Date(Date.UTC(2026, 0, 1)) });

  test("TEST-002 AC-002: one VEVENT with the stable fields", () => {
    expect(unfold(ics)).toContain("BEGIN:VEVENT");
    expect(property(ics, "UID")).toBe("lagos-tech-summit@ivent.app");
    expect(property(ics, "DTSTAMP")).toBe("20260101T000000Z");
    expect(property(ics, "STATUS")).toBe("CONFIRMED");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });

  test("TEST-002 AC-002: times are the absolute instants, so a client cannot shift them", () => {
    expect(property(ics, "DTSTART")).toBe("20260601T080000Z");
    expect(property(ics, "DTEND")).toBe("20260601T113000Z");
    expect(property(ics, "X-WR-TIMEZONE")).toBe("Africa/Lagos");
  });

  test("TEST-004 AC-003: every content line is a valid CRLF-terminated line of at most 75 octets", () => {
    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");
    for (const line of ics.split("\r\n").filter(Boolean)) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
  });

  test("TEST-004 AC-003: long unicode text is folded without splitting characters", () => {
    const long = buildIcs(
      { ...summit, description: "Café crème — ".repeat(40).trim() },
      { now: new Date(Date.UTC(2026, 0, 1)) }
    );
    for (const line of long.split("\r\n").filter(Boolean)) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
    const description = property(long, "DESCRIPTION");
    expect(unescapeIcs(description ?? "")).toContain("Café crème —");
    expect(unescapeIcs(description ?? "")).not.toContain("\uFFFD");
  });

  test("TEST-005 AC-003: commas, semicolons and newlines are escaped and round-trip", () => {
    const messy = buildIcs(
      { ...summit, title: "Summit; day one, part 1" },
      { now: new Date(Date.UTC(2026, 0, 1)) }
    );
    const summary = property(messy, "SUMMARY") ?? "";
    expect(summary).toContain("\\;");
    expect(summary).toContain("\\,");
    expect(unescapeIcs(summary)).toBe("Summit; day one, part 1");
    expect(unescapeIcs(property(messy, "DESCRIPTION") ?? "")).toContain("\nBring ID");
  });
});

describe("AC-002: daylight saving is resolved per instant", () => {
  test("TEST-003 AC-002: the offset differs across the fall-back boundary", () => {
    const before = new Date(Date.UTC(2026, 10, 1, 4, 30));
    const after = new Date(Date.UTC(2026, 10, 1, 6, 30));
    expect(timeZoneOffsetMinutes(before, "America/New_York")).toBe(-240);
    expect(timeZoneOffsetMinutes(after, "America/New_York")).toBe(-300);
  });

  test("TEST-003 AC-002: an event crossing the boundary shows local wall times", () => {
    const range = formatEventTimeRange({
      ...summit,
      timezone: "America/New_York",
      startDate: Date.UTC(2026, 10, 1, 4, 30),
      endDate: Date.UTC(2026, 10, 1, 6, 30),
    });
    expect(range).toBe("Sunday, 1 November 2026, 00:30 - 01:30 (America/New_York)");
  });

  test("TEST-002 AC-002: an invalid zone falls back to UTC instead of throwing", () => {
    const ics = buildIcs(
      { ...summit, timezone: "Mars/Olympus" },
      { now: new Date(Date.UTC(2026, 0, 1)) }
    );
    expect(property(ics, "X-WR-TIMEZONE")).toBe("UTC");
    expect(property(ics, "DTSTART")).toBe("20260601T080000Z");
  });
});

describe("AC-008: location is real, never invented", () => {
  test("TEST-010 AC-008: physical events join the address fields", () => {
    expect(calendarLocation(summit)).toBe(
      "Landmark Centre, Water Corporation Rd, Lagos, Lagos, Nigeria"
    );
    expect(calendarLocation({ ...summit, venue: undefined, address: undefined })).toBe(
      "Lagos, Lagos, Nigeria"
    );
  });

  test("TEST-010 AC-008: online events say Online and carry the event URL", () => {
    const online = buildIcs(
      {
        ...summit,
        locationType: "online",
        venue: undefined,
        address: undefined,
        url: "https://ivent.example/events/lagos-tech-summit",
      },
      { now: new Date(Date.UTC(2026, 0, 1)) }
    );
    expect(property(online, "LOCATION")).toBe("Online");
    expect(unescapeIcs(property(online, "DESCRIPTION") ?? "")).toContain(
      "Join online: https://ivent.example/events/lagos-tech-summit"
    );
  });

  test("TEST-010 AC-008: no address is invented when every location field is missing", () => {
    expect(
      calendarLocation({
        ...summit,
        venue: undefined,
        address: undefined,
        city: undefined,
        state: undefined,
        country: undefined,
      })
    ).toBe("Location to be announced");
  });
});

describe("AC-005/AC-006: provider links", () => {
  test("TEST-008 AC-005: Google link carries UTC dates, the title, and the zone", () => {
    const url = new URL(googleCalendarUrl(summit));
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("dates")).toBe("20260601T080000Z/20260601T113000Z");
    expect(url.searchParams.get("text")).toBe("Lagos Tech Summit, 2026");
    expect(url.searchParams.get("ctz")).toBe("Africa/Lagos");
    expect(url.searchParams.get("location")).toContain("Landmark Centre");
  });

  test("TEST-009 AC-006: Outlook link carries ISO instants and the subject", () => {
    const url = new URL(outlookCalendarUrl(summit));
    expect(url.hostname).toBe("outlook.live.com");
    expect(url.searchParams.get("startdt")).toBe("2026-06-01T08:00:00Z");
    expect(url.searchParams.get("enddt")).toBe("2026-06-01T11:30:00Z");
    expect(url.searchParams.get("subject")).toBe("Lagos Tech Summit, 2026");
  });

  test("TEST-012 AC-010: links carry no attendee data", () => {
    for (const url of [googleCalendarUrl(summit), outlookCalendarUrl(summit)]) {
      expect(url).not.toMatch(/attendee|email|qr/i);
    }
  });
});

describe("AC-001: attachment filename", () => {
  test("TEST-001 AC-001: the slug becomes a safe filename", () => {
    expect(calendarFileName("lagos-tech-summit")).toBe("lagos-tech-summit.ics");
    expect(calendarFileName('../evil "name"')).toBe("..-evil--name.ics");
    expect(calendarFileName('../../etc/passwd')).not.toContain("/");
    expect(calendarFileName("")).toBe("event.ics");
  });
});
