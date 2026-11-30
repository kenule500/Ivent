// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";

import CalendarActions from "@/components/calendar-actions";

const event = {
  slug: "lagos-tech-summit",
  title: "Lagos Tech Summit, 2026",
  description: "A day of talks.",
  startDate: Date.UTC(2026, 5, 1, 8, 0, 0),
  endDate: Date.UTC(2026, 5, 1, 11, 30, 0),
  timezone: "Africa/Lagos",
  locationType: "physical" as const,
  venue: "Landmark Centre",
  city: "Lagos",
  country: "Nigeria",
};

describe("AC-004: the action group is usable with a keyboard and a screen reader", () => {
  test("TEST-006 AC-004: three named links point at the download and both providers", () => {
    render(<CalendarActions event={event} />);

    const download = screen.getByRole("link", {
      name: /download lagos tech summit, 2026 calendar file/i,
    });
    expect(download).toHaveAttribute("href", "/api/events/lagos-tech-summit/calendar.ics");
    expect(download).toHaveAttribute("download", "lagos-tech-summit.ics");

    const google = screen.getByRole("link", { name: /add .* to google calendar/i });
    expect(google.getAttribute("href")).toContain("calendar.google.com");
    expect(google).toHaveAttribute("target", "_blank");
    expect(google).toHaveAttribute("rel", "noopener noreferrer");

    const outlook = screen.getByRole("link", { name: /add .* to outlook/i });
    expect(outlook.getAttribute("href")).toContain("outlook.live.com");
  });

  test("TEST-006 AC-004: every action meets the 44px touch target", () => {
    render(<CalendarActions event={event} />);
    for (const link of screen.getAllByRole("link")) {
      expect(link.className).toContain("h-11");
    }
  });

  test("TEST-006 AC-004: nothing renders when the event lacks the fields the links need", () => {
    const { container } = render(<CalendarActions event={{ title: "Draft" }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
