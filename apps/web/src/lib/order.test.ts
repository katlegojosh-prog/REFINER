import { afterEach, describe, expect, it } from "vitest";

import { resetShelfPolicy, setShelfPolicy } from "@refiner/contract";

import type { Product } from "../data/types";
import type { CountSave } from "./saves";
import {
  NEED_COUNTS,
  orderByThursday,
  orderLines,
  usageFor,
  usageLine,
} from "./order";

const NOW = new Date("2026-12-11T12:00:00.000Z");

function save(overrides: Partial<CountSave> = {}): CountSave {
  return {
    at: "2026-12-10T09:00:00.000Z",
    productId: "p1",
    name: "Clover Full Cream Milk",
    by: "Katlego",
    login: "manager@sediba.store",
    before: 10,
    after: 8,
    buy: 15,
    expiry: "2026-12-14",
    ...overrides,
  };
}

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    schemaVersion: 6,
    barcode: "6001240100011",
    name: "Clover Full Cream Milk",
    size: "1L",
    category: "Dairy",
    qty: 2,
    buy: 15,
    sell: 21.99,
    expiry: "2026-12-14",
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

describe("units used a day", () => {
  it("uses the drop over seven days and the days that had a count", () => {
    // 2 + 3 + 1 + 4 = 10 units over four days: 3 a day, 21 for a week.
    const saves = [
      save({ at: "2026-12-05T09:00:00.000Z", before: 20, after: 18 }),
      save({ at: "2026-12-07T09:00:00.000Z", before: 18, after: 15 }),
      save({ at: "2026-12-09T09:00:00.000Z", before: 15, after: 14 }),
      save({ at: "2026-12-10T09:00:00.000Z", before: 14, after: 10 }),
      // Outside the seven days: not counted.
      save({ at: "2026-12-01T09:00:00.000Z", before: 30, after: 20 }),
    ];

    const usage = usageFor(saves, "p1", NOW);

    expect(usage.enough).toBe(true);
    expect(usage.counts).toBe(4);
    expect(usage.perDay).toBe(3);
    expect(usage.buy7).toBe(21);
    expect(usageLine(usage)).toBe("Use about 3 a day. Buy about 21 for 7 days.");
  });

  it("asks for three counts when the week has fewer", () => {
    const usage = usageFor(
      [save(), save({ at: "2026-12-09T09:00:00.000Z" })],
      "p1",
      NOW,
    );

    expect(usage.enough).toBe(false);
    expect(usage.counts).toBe(2);
    expect(usage.perDay).toBe(0);
    expect(NEED_COUNTS).toBe("Need 3 more counts");
  });
});

describe("the order list", () => {
  it("holds the short products and a whole buy amount", () => {
    setShelfPolicy({ lowStockUnits: 2 });

    const saves = [
      save({ at: "2026-12-05T09:00:00.000Z", before: 20, after: 18 }),
      save({ at: "2026-12-07T09:00:00.000Z", before: 18, after: 15 }),
      save({ at: "2026-12-09T09:00:00.000Z", before: 15, after: 14 }),
      save({ at: "2026-12-10T09:00:00.000Z", before: 14, after: 10 }),
    ];

    const lines = orderLines(
      [
        product(),
        product({ id: "p2", name: "Bread", qty: 6, expiry: "2026-12-20" }),
      ],
      saves,
      NOW,
    );

    expect(lines).toHaveLength(1);
    expect(lines[0]?.name).toBe("Clover Full Cream Milk");
    expect(lines[0]?.usage.buy7).toBe(21);
    expect(Number.isInteger(lines[0]?.usage.buy7)).toBe(true);
    // 2 units at 3 a day is less than one day of stock.
    expect(orderByThursday(lines)).toBe(true);
  });
});
