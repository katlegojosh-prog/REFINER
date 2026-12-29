import { describe, expect, it } from "vitest";

import {
  MARKDOWN_STEPS,
  belowCost,
  belowCostWarning,
  isMarkedDown,
  parsePrice,
  suggestedPrice,
} from "./markdown";

describe("suggestedPrice", () => {
  it("takes the two steps off the shelf price", () => {
    expect(MARKDOWN_STEPS).toEqual([25, 50]);
    expect(suggestedPrice(21.99, 25)).toBe(16.49);
    expect(suggestedPrice(21.99, 50)).toBe(11);
  });

  it("never goes below a cent, even with a silly step", () => {
    expect(suggestedPrice(0.01, 50)).toBe(0.01);
    expect(suggestedPrice(10, 100)).toBe(0.5);
  });

  it("keeps cents exact on awkward prices", () => {
    expect(suggestedPrice(32.99, 25)).toBe(24.74);
    expect(suggestedPrice(0.99, 25)).toBe(0.74);
  });
});

describe("losing money", () => {
  it("warns when the new price is under the cost price", () => {
    expect(belowCost(16.49, 18)).toBe(true);
    expect(belowCostWarning(16.49, 18)).toMatch(/lose money/);
    expect(belowCostWarning(16.49, 18)).toMatch(/still go ahead/);
  });

  it("says nothing when the price still covers the cost, or there is none", () => {
    expect(belowCost(16.49, 12)).toBe(false);
    expect(belowCostWarning(16.49, 12)).toBeNull();
    expect(belowCostWarning(1, 0)).toBeNull();
  });
});

describe("parsePrice", () => {
  it("reads a typed price with a rand sign, a space or a comma", () => {
    expect(parsePrice("R 12,50")).toBe(12.5);
    expect(parsePrice("12.5")).toBe(12.5);
    expect(parsePrice(" 7 ")).toBe(7);
  });

  it("gives null, not zero, for input it cannot read", () => {
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("abc")).toBeNull();
    expect(parsePrice("-4")).toBeNull();
  });
});

describe("isMarkedDown", () => {
  it("finds the record for the line", () => {
    expect(isMarkedDown([{ productId: "p1" }], "p1")).toBe(true);
    expect(isMarkedDown([{ productId: "p1" }], "p2")).toBe(false);
  });
});
