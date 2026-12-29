import { describe, expect, it } from "vitest";

import type { Product, WasteRecord } from "../data/types";
import {
  WASTE_REASONS,
  buildWasteRecord,
  reasonLabel,
  startOfWeek,
  wasteReport,
  wasteValue,
} from "./waste";

const NOW = new Date("2026-12-09T10:00:00.000Z"); // a Wednesday

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    schemaVersion: 4,
    barcode: "6001240100011",
    name: "Clover Full Cream Milk",
    size: "1L",
    category: "Dairy",
    qty: 6,
    buy: 15.99,
    sell: 21.99,
    expiry: "2026-12-08",
    note: "",
    createdBy: "uid_owner",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

function record(overrides: Partial<WasteRecord> = {}): WasteRecord {
  return {
    id: "w1",
    storeId: "s1",
    productId: "p1",
    name: "Milk",
    quantity: 1,
    reason: "expired",
    note: "",
    costValue: 10,
    basis: "cost",
    createdAt: "2026-12-08T09:00:00.000Z",
    createdBy: "uid_staff",
    ...overrides,
  };
}

describe("the reason list", () => {
  it("has the five reasons, and only Other asks for words", () => {
    expect(WASTE_REASONS.map((entry) => entry.id)).toEqual([
      "expired",
      "damaged",
      "stolen",
      "scan",
      "other",
    ]);
    expect(WASTE_REASONS.filter((entry) => entry.needsNote)).toHaveLength(1);
    expect(reasonLabel("stolen")).toBe("Stolen or short");
  });
});

describe("what the pulled stock cost", () => {
  it("uses the cost price when there is one", () => {
    expect(wasteValue(product({ buy: 15.99 }), 2)).toEqual({
      unit: 15.99,
      value: 31.98,
      basis: "cost",
    });
  });

  it("falls back to the sell price, and says so, when there is no cost price", () => {
    expect(wasteValue(product({ buy: 0, sell: 21.99 }), 1)).toEqual({
      unit: 21.99,
      value: 21.99,
      basis: "sell",
    });
  });

  it("rounds to cents", () => {
    expect(wasteValue(product({ buy: 0.335 }), 3).value).toBe(1.01);
  });
});

describe("buildWasteRecord", () => {
  const args = {
    storeId: "s1",
    product: product({ qty: 4, buy: 5 }),
    quantity: 4,
    reason: "expired" as const,
    user: "uid_staff",
    now: NOW,
  };

  it("keeps the line's name, quantity and the money", () => {
    expect(buildWasteRecord(args)).toEqual({
      storeId: "s1",
      productId: "p1",
      name: "Clover Full Cream Milk",
      quantity: 4,
      reason: "expired",
      note: "",
      costValue: 20,
      basis: "cost",
      createdAt: NOW.toISOString(),
      createdBy: "uid_staff",
    });
  });

  it("refuses Other with no note, and keeps a note when given", () => {
    expect(() => buildWasteRecord({ ...args, reason: "other" })).toThrow(/Other/);
    expect(() =>
      buildWasteRecord({ ...args, reason: "other", note: "   " }),
    ).toThrow(/Other/);
    expect(
      buildWasteRecord({ ...args, reason: "other", note: "  box crushed  " }).note,
    ).toBe("box crushed");
  });

  it("refuses a quantity of zero or more than the line holds", () => {
    expect(() => buildWasteRecord({ ...args, quantity: 0 })).toThrow(/one/);
    expect(() => buildWasteRecord({ ...args, quantity: 5 })).toThrow(/more/);
  });

  it("trims a long note to what the table holds", () => {
    const long = "x".repeat(260);
    expect(buildWasteRecord({ ...args, reason: "other", note: long }).note).toHaveLength(200);
  });
});

describe("the week", () => {
  it("starts on Monday, in UTC", () => {
    expect(startOfWeek(NOW).toISOString()).toBe("2026-12-07T00:00:00.000Z");
    const sunday = new Date("2026-12-13T23:00:00.000Z");
    expect(startOfWeek(sunday).toISOString()).toBe("2026-12-07T00:00:00.000Z");
    const monday = new Date("2026-12-07T00:00:00.000Z");
    expect(startOfWeek(monday).toISOString()).toBe("2026-12-07T00:00:00.000Z");
  });
});

describe("wasteReport", () => {
  const records = [
    record({ id: "a", reason: "expired", costValue: 40, createdAt: "2026-12-08T09:00:00.000Z" }),
    record({ id: "b", reason: "damaged", costValue: 10, createdAt: "2026-12-09T08:00:00.000Z" }),
    record({ id: "c", reason: "expired", costValue: 2.5, createdAt: "2026-12-07T00:00:00.000Z" }),
    // Last week: counted in the list of ten, not in this week's money.
    record({ id: "d", reason: "stolen", costValue: 99, createdAt: "2026-12-06T23:59:00.000Z" }),
  ];

  it("adds up only this week, with what happened before still in the list", () => {
    const report = wasteReport(records, NOW);
    expect(report.total).toBe(52.5);
    expect(report.count).toBe(3);
    expect(report.recent.map((entry) => entry.id)).toEqual(["b", "a", "c", "d"]);
  });

  it("splits by reason, biggest money first", () => {
    const report = wasteReport(records, NOW);
    expect(report.byReason.map((entry) => [entry.label, entry.total, entry.count])).toEqual([
      ["Expired", 42.5, 2],
      ["Damaged", 10, 1],
    ]);
  });

  it("leaves out a reason with nothing this week, and keeps ten at most", () => {
    const many = Array.from({ length: 14 }, (_, index) =>
      record({
        id: `m${String(index)}`,
        costValue: 1,
        createdAt: `2026-12-0${String(1 + (index % 8))}T09:00:00.000Z`,
      }),
    );
    const report = wasteReport([...many, ...records], NOW);
    expect(report.recent).toHaveLength(10);
    expect(report.byReason.some((entry) => entry.label === "Stolen or short")).toBe(false);
  });

  it("is empty, not broken, with no records", () => {
    expect(wasteReport([], NOW)).toMatchObject({ total: 0, count: 0, byReason: [], recent: [] });
  });
});
