import { beforeEach, describe, expect, it } from "vitest";

import { emptyPlanogram, setSlot, type Planogram } from "./plan";
import {
  buildCheckRecord,
  buildWalk,
  cellKey,
  checkLine,
  loadChecks,
  saveCheck,
  summarise,
  totalOf,
  type CellMark,
} from "./shelfCheck";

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

function planWithOneLine(): Planogram {
  return setSlot(emptyPlanogram(), 1, {
    row: 1,
    position: 1,
    productId: "p1",
    name: "Coke Original",
    size: "1 L",
    facings: 1,
    unitsPerFacing: 1,
  });
}

beforeEach(() => {
  (globalThis as { window?: unknown }).window = {
    localStorage: new MemoryStorage(),
  };
});

describe("the shelf check", () => {
  it("counts full, gap and wrong per fridge, and saves the name", () => {
    const walk = buildWalk(planWithOneLine());
    expect(walk).toHaveLength(8 * 6 * 4);
    expect(walk[0]).toMatchObject({
      fridgeId: 1,
      row: 1,
      position: 1,
      productName: "Coke Original",
    });
    expect(walk[1]?.productName).toBeNull();

    const marks: Record<string, CellMark> = {
      [cellKey(1, 1, 1)]: { mark: "full" },
      [cellKey(1, 1, 2)]: { mark: "gap" },
      [cellKey(1, 1, 3)]: { mark: "wrong", note: "Wrong product" },
      [cellKey(2, 1, 1)]: { mark: "gap" },
    };
    const counts = summarise(walk, marks);

    expect(counts[0]).toMatchObject({ full: 1, gap: 1, wrong: 1 });
    expect(counts[1]).toMatchObject({ full: 0, gap: 1, wrong: 0 });
    expect(totalOf(counts, "gap")).toBe(2);

    const record = buildCheckRecord({
      by: "Katlego",
      login: "manager@sediba.store",
      startedAt: new Date("2026-12-11T21:36:00.000Z"),
      endedAt: new Date("2026-12-11T21:40:30.000Z"),
      counts,
    });

    expect(record.by).toBe("Katlego");
    expect(record.login).toBe("manager@sediba.store");
    expect(record.minutes).toBe(4);
    expect(loadChecks("store_1")).toEqual([]);

    const saved = saveCheck("store_1", record);
    expect(saved).toHaveLength(1);
    expect(loadChecks("store_1")[0]?.by).toBe("Katlego");
    expect(checkLine(record)).toBe(
      "Last check: 11 Dec 21:40, by Katlego (manager@sediba.store), 4 min, 2 gaps.",
    );
  });

  it("falls back to the sign-in label when the name is skipped", () => {
    const walk = buildWalk(null);
    const record = buildCheckRecord({
      by: "   ",
      login: "Local demo",
      startedAt: new Date("2026-12-11T21:36:00.000Z"),
      endedAt: new Date("2026-12-11T21:37:00.000Z"),
      counts: summarise(walk, {}),
    });

    expect(record.by).toBe("");
    expect(record.login).toBe("Local demo");
    expect(record.minutes).toBe(1);
    expect(checkLine(record)).toBe(
      "Last check: 11 Dec 21:37, by Local demo, 1 min, 0 gaps.",
    );
  });

  it("says Not signed in when there is neither a name nor a label", () => {
    const record = buildCheckRecord({
      by: "",
      login: "",
      startedAt: new Date("2026-12-11T21:36:00.000Z"),
      endedAt: new Date("2026-12-11T21:37:00.000Z"),
      counts: [],
    });

    expect(checkLine(record)).toContain("by Not signed in");
  });
});
