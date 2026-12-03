import { describe, expect, it } from "vitest";

import {
  EMPTY_PRODUCT_INPUT,
  isPlausibleBarcode,
  normaliseProductInput,
  type ProductInput,
} from "./domain/productDoc.js";

function input(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    ...EMPTY_PRODUCT_INPUT,
    name: "White Bread",
    expiry: "2026-12-08",
    ...overrides,
  };
}

describe("normaliseProductInput", () => {
  it("trims whitespace", () => {
    const out = normaliseProductInput(input({ name: "  Bread  ", barcode: " 123 " }));
    expect(out.name).toBe("Bread");
    expect(out.barcode).toBe("123");
  });

  it("rounds money to two decimals", () => {
    const out = normaliseProductInput(input({ buy: 10.005, sell: 14.999 }));
    expect(out.buy).toBe(10.01);
    expect(out.sell).toBe(15);
  });

  it("clamps quantities and prices into the ranges the rules allow", () => {
    const out = normaliseProductInput(
      input({ qty: -5, buy: -1, sell: Number.POSITIVE_INFINITY }),
    );
    expect(out.qty).toBe(0);
    expect(out.buy).toBe(0);
    expect(out.sell).toBe(1_000_000);
  });

  it("turns NaN into zero rather than propagating it", () => {
    const out = normaliseProductInput(
      input({ qty: Number.NaN, buy: Number.NaN }),
    );
    expect(out.qty).toBe(0);
    expect(out.buy).toBe(0);
  });

  it("truncates a fractional quantity", () => {
    expect(normaliseProductInput(input({ qty: 2.9 })).qty).toBe(2);
  });

  it("caps strings at the storage limits", () => {
    const out = normaliseProductInput(
      input({ name: "a".repeat(200), note: "b".repeat(900), size: "c".repeat(80) }),
    );
    expect(out.name).toHaveLength(120);
    expect(out.note).toHaveLength(500);
    expect(out.size).toHaveLength(40);
  });
});

describe("isPlausibleBarcode", () => {
  it("accepts the formats a shop actually scans", () => {
    for (const code of [
      "6001240100011", // EAN-13
      "123456", // EAN-6 / short internal code
      "012345678905", // UPC-A
      "ABC-1234", // alphanumeric container code
    ]) {
      expect(isPlausibleBarcode(code), code).toBe(true);
    }
  });

  it("rejects camera noise", () => {
    for (const code of ["", "   ", "1", "12", "<>", "hello world", "x".repeat(40)]) {
      expect(isPlausibleBarcode(code), code).toBe(false);
    }
  });

  it("trims before judging", () => {
    expect(isPlausibleBarcode("  6001240100011  ")).toBe(true);
  });
});
