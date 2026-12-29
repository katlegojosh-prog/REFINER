import { describe, expect, it } from "vitest";

import {
  DATE_CHOICES,
  chipFor,
  dateFromChip,
  expiryForChip,
  isDateMissing,
} from "./dates";

/** A fixed Friday, so the test cannot depend on the machine's clock. */
const NOW = new Date("2026-12-11T09:30:00.000Z");

describe("date chips", () => {
  it("offers the six choices the shop asked for", () => {
    expect(DATE_CHOICES.map((choice) => choice.label)).toEqual([
      "Today",
      "+3 days",
      "+7 days",
      "+14 days",
      "+30 days",
      "Not sure",
    ]);
  });

  it("turns a chip into a real calendar date, counting from today", () => {
    expect(dateFromChip(0, NOW)).toBe("2026-12-11");
    expect(dateFromChip(3, NOW)).toBe("2026-12-14");
    expect(dateFromChip(7, NOW)).toBe("2026-12-18");
    expect(dateFromChip(14, NOW)).toBe("2026-12-25");
    expect(dateFromChip(30, NOW)).toBe("2027-01-10");
  });

  it("writes no date at all for Not sure", () => {
    expect(expiryForChip("unsure", NOW)).toBe("");
    expect(isDateMissing(expiryForChip("unsure", NOW))).toBe(true);
  });

  it("finds the chip that matches a saved date", () => {
    expect(chipFor("2026-12-18", NOW)).toBe("7");
    expect(chipFor("", NOW)).toBe("unsure");
    expect(chipFor("2026-12-20", NOW)).toBeNull();
  });
});
