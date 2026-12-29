import { beforeEach, describe, expect, it } from "vitest";

import type { Product } from "../data/types";
import type { Planogram } from "../planogram/plan";
import {
  appendShiftLog,
  buildShiftJobs,
  loadShiftLog,
  loadShiftTicks,
  saveShiftTicks,
  shiftProgress,
} from "./shift";

const NOW = new Date("2026-12-11T10:00:00.000Z");

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    schemaVersion: 6,
    barcode: "6001240100011",
    name: "Clover Full Cream Milk",
    size: "1L",
    category: "Dairy",
    qty: 6,
    buy: 15.99,
    sell: 21.99,
    expiry: "2026-12-11",
    note: "",
    createdBy: "uid_owner",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

function slot(productId: string, name: string): { row: number; position: number; productId: string; name: string; size: string; facings: number; unitsPerFacing: number } {
  return { row: 1, position: 1, productId, name, size: "1 L", facings: 1, unitsPerFacing: 1 };
}

function plan(fridgeSlots: ReturnType<typeof slot>[]): Planogram {
  return {
    fridges: [
      { id: 1, name: "Fridge 1", slots: fridgeSlots },
      { id: 2, name: "Fridge 2", slots: [] },
    ],
  };
}

class MemoryStorage {
  private readonly map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

beforeEach(() => {
  (globalThis as { window?: unknown }).window = {
    localStorage: new MemoryStorage(),
  };
});

describe("the three shift jobs", () => {
  it("builds each job from the shop's own rows", () => {
    const jobs = buildShiftJobs({
      products: [
        product(),
        product({ id: "p2", name: "Albany White Bread", expiry: "2026-12-20" }),
        product({ id: "p3", name: "Koo Beans", expiry: "" }),
      ],
      plan: plan([slot("", "Coke Original"), slot("gone", "Old line")]),
      now: NOW,
    });

    expect(jobs.map((job) => job.id)).toEqual(["rotate", "dates", "gaps"]);
    expect(jobs[0]?.detail).toBe(
      "Oldest dates to the front: Clover Full Cream Milk · 11 Dec.",
    );
    expect(jobs[1]?.detail).toBe("1 row needs a date.");
    expect(jobs[2]?.detail).toBe("2 planogram cells have no product.");
    expect(jobs.every((job) => job.autoDone === false)).toBe(true);
  });

  it("shows a job with nothing to do as done", () => {
    const jobs = buildShiftJobs({
      products: [product({ expiry: "2026-12-20" })],
      plan: plan([slot("p1", "Clover Full Cream Milk")]),
      now: NOW,
    });

    expect(jobs[1]?.detail).toBe("All dates are set.");
    expect(jobs[1]?.autoDone).toBe(true);
    expect(jobs[2]?.detail).toBe("No gaps.");
    expect(jobs[2]?.autoDone).toBe(true);
    expect(shiftProgress(jobs, {})).toBe(2);
    expect(shiftProgress(jobs, { rotate: "2026-12-11T10:05:00.000Z" })).toBe(3);
  });
});

describe("shift ticks", () => {
  it("keeps the time, stays for the day and resets the next day", () => {
    saveShiftTicks("uid_owner", NOW, { rotate: "2026-12-11T10:05:00.000Z" });
    expect(loadShiftTicks("uid_owner", NOW)).toEqual({
      rotate: "2026-12-11T10:05:00.000Z",
    });

    const tomorrow = new Date("2026-12-12T09:00:00.000Z");
    expect(loadShiftTicks("uid_owner", tomorrow)).toEqual({});
  });

  it("writes a log line on this phone", () => {
    appendShiftLog("uid_owner", "dates", "2026-12-11T10:06:00.000Z");
    expect(loadShiftLog("uid_owner")).toEqual([
      { job: "dates", at: "2026-12-11T10:06:00.000Z" },
    ]);
  });
});
