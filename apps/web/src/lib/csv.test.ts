import { describe, expect, it } from "vitest";

import type { Product } from "../data/types";
import { csvFileName, toCsv } from "./csv";

/** 2026-12-03T10:00:00Z — a fixed "today". */
const NOW = new Date("2026-12-03T10:00:00.000Z");

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "p1",
    schemaVersion: 4,
    barcode: "6001240100011",
    name: "Clover Full Cream Milk",
    size: "1L",
    category: "Dairy",
    qty: 4,
    buy: 15.99,
    sell: 21.99,
    expiry: "2026-12-10",
    note: "",
    createdBy: "uid_owner",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

describe("csvFileName", () => {
  it("takes the name from the store", () => {
    expect(csvFileName("SEDIBA SPAR EXPRESS", NOW)).toBe(
      "sediba-spar-express-2026-12-03.csv",
    );
    expect(csvFileName("  Jabulani Mini Market!  ", NOW)).toBe(
      "jabulani-mini-market-2026-12-03.csv",
    );
  });

  it("falls back to stock when the name is empty", () => {
    expect(csvFileName("", NOW)).toBe("stock-2026-12-03.csv");
  });
});

describe("toCsv", () => {
  it("writes the header and one row per line", () => {
    const rows = toCsv([product()], NOW).split("\n");
    expect(rows[0]).toBe(
      "Barcode,Name,Size,Units,Cost price,Shelf price,Use by date,Status,Note",
    );
    expect(rows).toHaveLength(2);
    expect(rows[1]).toBe(
      "6001240100011,Clover Full Cream Milk,1L,4,15.99,21.99,2026-12-10,soon,",
    );
  });

  it("quotes a comma, a quote and a newline", () => {
    const csv = toCsv(
      [
        product({ name: 'Milk, "full" cream', note: "check\ndaily" }),
      ],
      NOW,
    );
    expect(csv).toContain('"Milk, ""full"" cream"');
    expect(csv).toContain('"check\ndaily"');
  });

  it("uses the shelf policy for the status column", () => {
    const csv = toCsv(
      [
        product({ id: "a", expiry: "2026-12-02" }),
        product({ id: "b", expiry: "2026-12-05" }),
        product({ id: "c", expiry: "2026-12-20" }),
      ],
      NOW,
    );
    const statuses = csv
      .split("\n")
      .slice(1)
      .map((row) => row.split(",")[7]);
    expect(statuses).toEqual(["expired", "urgent", "ok"]);
  });
});
