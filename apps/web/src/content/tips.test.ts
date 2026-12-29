import { describe, expect, it } from "vitest";

import type { Product } from "../data/types";
import { pickTip, tipCandidates } from "./tips";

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
    qty: 9,
    buy: 15.99,
    sell: 21.99,
    expiry: day(40),
    note: "",
    createdBy: "uid_owner",
    createdAt: "2026-12-08T08:00:00.000Z",
    updatedAt: "2026-12-08T08:00:00.000Z",
    ...overrides,
  };
}

describe("tipCandidates", () => {
  it("asks for a markdown list when four lines expire this week", () => {
    const tips = tipCandidates(
      [
        product({ id: "a", expiry: day(1), qty: 9 }),
        product({ id: "b", expiry: day(3), qty: 9 }),
        product({ id: "c", expiry: day(5), qty: 9 }),
        product({ id: "d", expiry: day(7), qty: 9 }),
      ],
      NOW,
    );
    const markdown = tips.find((tip) => tip.id === "tip:markdown");
    expect(markdown?.text).toContain("4 lines expire");
    expect(markdown?.action).toBe("report");
  });

  it("asks if the shelf is covered after three quiet days", () => {
    const tips = tipCandidates(
      [product({ createdAt: "2026-12-01T08:00:00.000Z" })],
      NOW,
    );
    expect(tips.some((tip) => tip.id === "tip:stale")).toBe(true);
  });

  it("does not nag about a line added today", () => {
    const tips = tipCandidates([product({ createdAt: NOW.toISOString() })], NOW);
    expect(tips.some((tip) => tip.id === "tip:stale")).toBe(false);
  });

  it("asks for a first line when the shelf is empty", () => {
    const tips = tipCandidates([], NOW);
    expect(tips.map((tip) => tip.id)).toEqual(["tip:empty"]);
  });
});

describe("pickTip", () => {
  const tip = { id: "tip:low", text: "x", actionLabel: "y", action: "stock" as const };

  it("shows a tip that is neither dismissed nor seen today", () => {
    expect(pickTip([tip], [], [])?.id).toBe("tip:low");
  });

  it("never shows a dismissed tip again", () => {
    expect(pickTip([tip], ["tip:low"], [])).toBeNull();
  });

  it("does not repeat a tip in the same day", () => {
    expect(pickTip([tip], [], ["tip:low"])).toBeNull();
  });
});
