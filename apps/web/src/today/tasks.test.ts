import { afterEach, describe, expect, it, vi } from "vitest";

import { setShelfPolicy, resetShelfPolicy } from "@refiner/contract";

import type { Product } from "../data/types";
import {
  buildTodayTasks,
  loadDone,
  saveDone,
  tasksToShow,
  todayKey,
} from "./tasks";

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

describe("buildTodayTasks", () => {
  it("puts the most overdue line first, then today, tomorrow and low stock", () => {
    const tasks = buildTodayTasks(
      [
        product({ id: "low", name: "Bread", qty: 1, expiry: day(60) }),
        product({ id: "tomorrow", name: "Yoghurt", expiry: day(1) }),
        product({ id: "today", name: "Milk", expiry: day(0) }),
        product({ id: "expired", name: "Sauce", expiry: day(-2) }),
      ],
      NOW,
    );
    expect(tasks.map((task) => task.kind)).toEqual([
      "expired",
      "today",
      "today",
      "low",
    ]);
    expect(tasks[0]?.action).toBe("Pull");
    expect(tasks[1]?.action).toBe("Pull");
    expect(tasks[2]?.action).toBe("Pull");
    expect(tasks[3]?.action).toBe("Add stock");
  });

  it("uses the correct words for 0, 1 and 2 days left", () => {
    expect(buildTodayTasks([product({ id: "a", expiry: day(0), qty: 3 })], NOW)[0]?.detail).toBe("Expires today · 3 in stock");
    expect(buildTodayTasks([product({ id: "b", expiry: day(1), qty: 4 })], NOW)[0]?.detail).toBe("Expires tomorrow · 4 in stock");
    expect(buildTodayTasks([product({ id: "c", expiry: day(2), qty: 5 })], NOW)[0]?.detail).toBe("Expires in 2 days · 5 in stock");
  });

  it("says nothing about a line that is far from its date and not low", () => {
    const tasks = buildTodayTasks([product({ qty: 40, expiry: day(90) })], NOW);
    expect(tasks).toHaveLength(0);
  });

  it("uses the live low stock number", () => {
    setShelfPolicy({ lowStockUnits: 5 });
    const tasks = buildTodayTasks([product({ qty: 5, expiry: day(90) })], NOW);
    expect(tasks.map((task) => task.kind)).toEqual(["low"]);
    expect(tasks[0]?.detail).toContain("low stock is 5 or fewer");
  });

  it("shows at most five, skipping the ticked ones", () => {
    const products = Array.from({ length: 8 }, (_, index) =>
      product({ id: `p${String(index)}`, name: `Line ${String(index)}`, expiry: day(-index - 1) }),
    );
    const tasks = buildTodayTasks(products, NOW);
    expect(tasks).toHaveLength(8);
    expect(tasksToShow(tasks, [])).toHaveLength(5);
    const done = tasks.slice(0, 2).map((task) => task.id);
    const shown = tasksToShow(tasks, done);
    expect(shown).toHaveLength(5);
    expect(shown.some((task) => done.includes(task.id))).toBe(false);
  });
});

describe("the tick list for the day", () => {
  it("builds the day key from local date parts", () => {
    const early = new Date(2026, 11, 9, 0, 30);
    expect(todayKey(early)).toBe("2026-12-09");
    const morning = new Date(2026, 0, 5, 9, 0);
    expect(todayKey(morning)).toBe("2026-01-05");
  });

  it("remembers what was ticked and forgets it the next day", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
      },
    });

    saveDone("uid_owner", NOW, ["expired:p1"]);
    expect(loadDone("uid_owner", NOW)).toEqual(["expired:p1"]);

    const tomorrow = new Date("2026-12-10T09:00:00.000Z");
    expect(loadDone("uid_owner", tomorrow)).toEqual([]);

    vi.unstubAllGlobals();
  });
});
