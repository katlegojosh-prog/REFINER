import { afterEach, describe, expect, it } from "vitest";

import { resetShelfPolicy } from "@refiner/contract";

import type { Product } from "../data/types";
import {
  SPINE_DAYS,
  buildSpine,
  ledgerGroups,
  lineCount,
  spineFigures,
} from "./spine";

const NOW = new Date("2026-12-09T10:00:00.000Z");

function day(offset: number): string {
  const at = new Date(
    Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate() + offset),
  );
  return at.toISOString().slice(0, 10);
}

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
    expiry: day(30),
    note: "",
    createdBy: "uid_owner",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

afterEach(() => {
  resetShelfPolicy();
});

describe("buildSpine", () => {
  it("gives fourteen days, today first, and counts the lines on each", () => {
    const days = buildSpine(
      [
        product({ id: "a", expiry: day(0) }),
        product({ id: "b", expiry: day(0) }),
        product({ id: "c", expiry: day(3) }),
        product({ id: "late", expiry: day(-2) }),
        product({ id: "none", expiry: "" }),
      ],
      NOW,
    );

    expect(days).toHaveLength(SPINE_DAYS);
    expect(days[0]?.date).toBe(day(0));
    expect(days[0]?.count).toBe(2);
    expect(days[3]?.count).toBe(1);
    expect(days[1]?.count).toBe(0);
    expect(days.reduce((sum, entry) => sum + entry.count, 0)).toBe(3);
  });

  it("colours each column with the date rule's own tone", () => {
    const days = buildSpine([], NOW);
    expect(days[0]?.tone).toBe("danger");
    expect(days[1]?.tone).toBe("danger");
    expect(days[3]?.tone).toBe("ok");
    expect(days[13]?.tone).toBe("ok");
  });

  it("names each column's day in words", () => {
    const days = buildSpine([], NOW);
    expect(days[0]?.title).toBe("Wed 9 Dec");
    expect(days[0]?.dayOfMonth).toBe("9");
  });
});

describe("spineFigures", () => {
  it("counts what waits now, what is low and how many lines there are", () => {
    const figures = spineFigures(
      [
        product({ id: "today", expiry: day(0), qty: 6 }),
        product({ id: "past", expiry: day(-1), qty: 2 }),
        product({ id: "later", expiry: day(20), qty: 40 }),
        product({ id: "none", expiry: "", qty: 1 }),
      ],
      NOW,
    );

    expect(figures.today).toBe(1);
    expect(figures.past).toBe(1);
    expect(figures.low).toBe(2);
    expect(figures.lines).toBe(4);
    expect(figures.units).toBe(49);
    expect(figures.missing).toBe(1);
  });
});

describe("the ledger", () => {
  const shelf = [
    product({ id: "past", name: "Sauce", expiry: day(-1) }),
    product({ id: "today", name: "Milk", expiry: day(0) }),
    product({ id: "hours", name: "Yoghurt", expiry: day(1) }),
    product({ id: "week", name: "Bread", expiry: day(3) }),
    product({ id: "later", name: "Tea", expiry: day(20) }),
    product({ id: "none", name: "Salt", expiry: "" }),
  ];

  it("groups every line when no day is picked", () => {
    const groups = ledgerGroups(shelf, NOW, null);
    expect(groups.map((group) => group.title)).toEqual([
      "Past the date",
      "Today",
      "Within 48 hours",
      "This week",
      "Later",
      "Date missing",
    ]);
    expect(groups.map((group) => group.lines.length)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it("lists one day, and the past, when a column is picked", () => {
    const groups = ledgerGroups(shelf, NOW, 3);
    expect(groups.map((group) => group.title)).toEqual([
      "Past the date",
      "Sat 12 Dec",
    ]);
    expect(groups[1]?.lines.map((line) => line.id)).toEqual(["week"]);
  });

  it("says how many lines are in a group", () => {
    expect(lineCount(1)).toBe("1 line");
    expect(lineCount(4)).toBe("4 lines");
  });
});
