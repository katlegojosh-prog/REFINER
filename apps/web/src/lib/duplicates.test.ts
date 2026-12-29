import { describe, expect, it } from "vitest";

import type { Product, ProductInput } from "../data/types";
import { findBarcodeDuplicate, mergeInput } from "./duplicates";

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
    expiry: "2026-12-10",
    note: "Chilled aisle",
    createdBy: "uid_owner",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

function input(overrides: Partial<ProductInput> = {}): ProductInput {
  return {
    barcode: "6001240100011",
    name: "Clover Full Cream Milk",
    size: "1L",
    category: "Dairy",
    qty: 3,
    buy: 16.5,
    sell: 22.5,
    expiry: "2026-12-18",
    note: "New delivery",
    ...overrides,
  };
}

describe("findBarcodeDuplicate", () => {
  it("finds the line with the same barcode", () => {
    const shelf = [product(), product({ id: "p2", barcode: "6001240100028" })];
    expect(findBarcodeDuplicate(shelf, "6001240100011")?.id).toBe("p1");
  });

  it("ignores spaces around the typed code", () => {
    expect(findBarcodeDuplicate([product()], "  6001240100011 ")?.id).toBe("p1");
  });

  it("does not call the edited line a duplicate of itself", () => {
    expect(findBarcodeDuplicate([product()], "6001240100011", "p1")).toBeNull();
  });

  it("returns null for a blank code or an unknown one", () => {
    expect(findBarcodeDuplicate([product()], "   ")).toBeNull();
    expect(findBarcodeDuplicate([product()], "999")).toBeNull();
  });
});

describe("mergeInput", () => {
  it("adds the quantity and keeps the older expiry", () => {
    const merged = mergeInput(product(), input());
    expect(merged.qty).toBe(9);
    expect(merged.expiry).toBe("2026-12-10");
  });

  it("takes the incoming date when it is the older one", () => {
    const merged = mergeInput(
      product({ expiry: "2026-12-20" }),
      input({ expiry: "2026-12-04" }),
    );
    expect(merged.expiry).toBe("2026-12-04");
  });

  it("keeps the saved line's name, size, prices and note", () => {
    const merged = mergeInput(product(), input());
    expect(merged).toMatchObject({
      name: "Clover Full Cream Milk",
      size: "1L",
      buy: 15.99,
      sell: 21.99,
      note: "Chilled aisle",
    });
  });

  it("keeps the quantity inside the allowed range", () => {
    expect(mergeInput(product({ qty: 0 }), input({ qty: -5 })).qty).toBe(0);
    expect(mergeInput(product({ qty: 99_999 }), input({ qty: 10 })).qty).toBe(
      100_000,
    );
    expect(mergeInput(product({ qty: 60_000 }), input({ qty: 50_000 })).qty).toBe(
      100_000,
    );
  });
});
