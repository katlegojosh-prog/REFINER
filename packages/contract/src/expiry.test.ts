import { describe, expect, it } from "vitest";

import {
  buildReport,
  daysUntil,
  formatMoney,
  money,
  parseCalendarDate,
  statusFor,
  summarise,
  type ReportLine,
} from "./domain/expiry.js";

/** 2026-12-03T10:00:00Z — a fixed "today" so nothing depends on the clock. */
const NOW = new Date("2026-12-03T10:00:00.000Z");

function line(overrides: Partial<ReportLine> = {}): ReportLine {
  return {
    name: "Clover Full Cream",
    size: "1L",
    expiry: "2026-12-10",
    qty: 4,
    buy: 12.5,
    ...overrides,
  };
}

describe("parseCalendarDate", () => {
  it("parses a real date", () => {
    expect(parseCalendarDate("2026-12-03")).toEqual({
      year: 2026,
      month: 12,
      day: 3,
    });
  });

  it("rejects a day the month does not have", () => {
    expect(parseCalendarDate("2026-02-30")).toBeNull();
    expect(parseCalendarDate("2025-02-29")).toBeNull();
  });

  it("accepts a leap day", () => {
    expect(parseCalendarDate("2024-02-29")).not.toBeNull();
  });

  it("rejects a non-ISO string", () => {
    for (const bad of ["", "03/12/2026", "2026-1-3", "2026-12-03T00:00:00Z"]) {
      expect(parseCalendarDate(bad)).toBeNull();
    }
  });
});

describe("daysUntil", () => {
  it("counts whole days from today", () => {
    expect(daysUntil("2026-12-03", NOW)).toBe(0);
    expect(daysUntil("2026-12-04", NOW)).toBe(1);
    expect(daysUntil("2026-12-10", NOW)).toBe(7);
    expect(daysUntil("2026-12-16", NOW)).toBe(13);
  });

  it("is negative once the date has passed", () => {
    expect(daysUntil("2026-12-02", NOW)).toBe(-1);
    expect(daysUntil("2026-11-30", NOW)).toBe(-3);
  });

  it("is not affected by the time of day", () => {
    const lateNight = new Date("2026-12-03T23:59:00.000Z");
    const earlyMorning = new Date("2026-12-03T00:01:00.000Z");
    expect(daysUntil("2026-12-10", lateNight)).toBe(daysUntil("2026-12-10", earlyMorning));
  });

  it("is null for an invalid date", () => {
    expect(daysUntil("not-a-date", NOW)).toBeNull();
  });
});

describe("statusFor", () => {
  it.each([
    ["2026-12-02", "expired"],
    ["2026-12-03", "urgent"],
    ["2026-12-05", "urgent"],
    ["2026-12-06", "soon"],
    ["2026-12-10", "soon"],
    ["2026-12-11", "ok"],
    ["nonsense", "unknown"],
  ] as const)("%s is %s", (expiry, expected) => {
    expect(statusFor(expiry, NOW)).toBe(expected);
  });
});

describe("money", () => {
  it("formats with two decimals and thousands spacing", () => {
    expect(money(0)).toBe("R0.00");
    expect(money(12.5)).toBe("R12.50");
    expect(money(1234.567)).toBe("R1 234.57");
    expect(money(-45)).toBe("-R45.00");
  });

  it("wears the store's own currency, not the rand", () => {
    expect(formatMoney(1234.5, "ZAR")).toBe("R1 234.50");
    expect(formatMoney(1234.5, "USD")).toBe("$1 234.50");
    expect(formatMoney(12.5, "EUR")).toBe("€12.50");
    expect(formatMoney(12.5, "KES")).toBe("KSh 12.50");
    expect(money(12.5, "GBP")).toBe("£12.50");
  });

  it("prints an unknown code instead of guessing a symbol", () => {
    expect(formatMoney(5, "xts")).toBe("XTS 5.00");
    expect(formatMoney(5, "")).toBe("R5.00");
  });
});

describe("summarise", () => {
  const lines: ReportLine[] = [
    line({ expiry: "2026-12-01", qty: 2, buy: 10 }), // expired, 2 units
    line({ expiry: "2026-12-05", qty: 1, buy: 20 }), // urgent, low stock
    line({ expiry: "2026-12-09", qty: 5, buy: 4 }), // soon
    line({ expiry: "2027-01-20", qty: 9, buy: 6 }), // ok
  ];

  it("counts each bucket", () => {
    const summary = summarise(lines, NOW);
    expect(summary.lines).toBe(4);
    expect(summary.units).toBe(17);
    expect(summary.expired).toBe(1);
    expect(summary.urgent).toBe(1);
    expect(summary.soon).toBe(1);
    expect(summary.lowStock).toBe(2);
  });

  it("values expired stock at cost", () => {
    expect(summarise(lines, NOW).expiredValue).toBe(20);
  });

  it("values stock expiring within 7 days at cost, excluding expired", () => {
    // 1 x 20 (urgent) + 5 x 4 (soon); the expired line is not at risk, it is lost.
    expect(summarise(lines, NOW).atRiskValue).toBe(40);
  });

  it("skips lines with an unreadable date", () => {
    const summary = summarise([line({ expiry: "" })], NOW);
    expect(summary.lines).toBe(1);
    expect(summary.expired).toBe(0);
    expect(summary.atRiskValue).toBe(0);
  });

  it("handles an empty shelf", () => {
    expect(summarise([], NOW)).toEqual({
      lines: 0,
      units: 0,
      expired: 0,
      urgent: 0,
      soon: 0,
      lowStock: 0,
      expiredValue: 0,
      atRiskValue: 0,
    });
  });
});

describe("buildReport", () => {
  const lines: ReportLine[] = [
    line({ name: "Clover", expiry: "2026-12-01", qty: 3, buy: 10 }),
    line({ name: "Brummer", expiry: "2026-12-05", qty: 2, buy: 22.5 }),
  ];

  it("is deterministic for the same input and clock", () => {
    expect(buildReport(lines, NOW)).toBe(buildReport(lines, NOW));
  });

  it("names the store and the generation date", () => {
    const report = buildReport(lines, NOW);
    expect(report).toContain("SEDIBA SPAR EXPRESS - STOCK REPORT");
    expect(report).toContain("Generated 2026-12-03 (UTC)");
  });

  it("uses the store's name and currency when it is given them", () => {
    const report = buildReport(lines, NOW, "Sediba Express", "USD");
    expect(report).toContain("Sediba Express - STOCK REPORT");
    expect(report).toContain("Already expired: $30.00");
    expect(report).toContain("At risk in 7 days: $45.00");
    expect(report).not.toContain("R30.00");
  });

  it("reports the counts and both values", () => {
    const report = buildReport(lines, NOW);
    expect(report).toContain("LINES: 2   UNITS: 5");
    expect(report).toContain("EXPIRED: 1");
    expect(report).toContain("Already expired: R30.00");
    expect(report).toContain("At risk in 7 days: R45.00");
  });

  it("lists what to act on, soonest first", () => {
    const report = buildReport(lines, NOW);
    expect(report.indexOf("Clover")).toBeLessThan(report.indexOf("Brummer"));
    expect(report).toContain("expired 2d ago");
    expect(report).toContain("2d left");
  });

  it("says so plainly when nothing expires this week", () => {
    const report = buildReport([line({ expiry: "2027-06-01" })], NOW);
    expect(report).toContain("Nothing expires within 7 days.");
  });

  it("always ends with the verification reminder", () => {
    expect(buildReport(lines, NOW).trimEnd().endsWith("before ordering.")).toBe(true);
  });
});
