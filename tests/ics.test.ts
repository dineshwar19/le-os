import { describe, it, expect } from "vitest";
import { escapeIcsText, formatIcsDate } from "@/server/modules/export/ics";

describe("iCalendar text escaping", () => {
  it("escapes commas, semicolons, backslashes and newlines", () => {
    expect(escapeIcsText("Study: A, B; C\\D\nE")).toBe("Study: A\\, B\; C\\\\D\\nE");
  });

  it("formats dates as UTC basic format", () => {
    expect(formatIcsDate(new Date("2026-12-27T10:05:03.000Z"))).toBe("20261227T100503Z");
  });
});
