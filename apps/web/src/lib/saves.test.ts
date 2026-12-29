import { beforeEach, describe, expect, it } from "vitest";

import {
  countSavesThisWeek,
  loadCountSaves,
  recordCountSave,
  type CountSave,
} from "./saves";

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

  clear(): void {
    this.map.clear();
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  get length(): number {
    return this.map.size;
  }
}

function save(at: string): CountSave {
  return {
    at,
    productId: "p1",
    name: "Clover Full Cream Milk",
    by: "Katlego",
    login: "manager@sediba.store",
    before: 6,
    after: 4,
    buy: 10,
    expiry: "2026-12-12",
  };
}

beforeEach(() => {
  (globalThis as { window?: unknown }).window = {
    localStorage: new MemoryStorage(),
  };
});

describe("saved counts journal", () => {
  it("counts only this week's saves, Monday onwards", () => {
    const now = new Date("2026-12-11T10:00:00.000Z");

    recordCountSave("uid", "store", save("2026-12-04T09:00:00.000Z"));
    recordCountSave("uid", "store", save("2026-12-07T09:00:00.000Z"));
    recordCountSave("uid", "store", save("2026-12-10T09:00:00.000Z"));

    const all = loadCountSaves("uid", "store");
    expect(all).toHaveLength(3);
    expect(countSavesThisWeek(all, now)).toHaveLength(2);
  });

  it("starts empty for a store that has no saves", () => {
    expect(loadCountSaves("uid", "other")).toEqual([]);
  });
});
