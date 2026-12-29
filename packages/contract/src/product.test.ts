import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  MIN_SUPPORTED_PRODUCT_SCHEMA_VERSION,
  PRODUCT_SCHEMA_VERSION,
} from "./current.js";
import { productV3Schema } from "./schema/product-v3.js";
import { productV4Schema } from "./schema/product-v4.js";
import { productV5Schema, PRODUCT_FIELDS } from "./schema/product-v5.js";
import {
  ContractError,
  MissingSchemaVersionError,
  UnknownProductGenerationError,
  productUpcasters,
  upcastProduct,
} from "./upcast.js";

const FIXTURE = fileURLToPath(new URL("../fixtures/product/v3.json", import.meta.url));

function v3Fixture(): Record<string, unknown> {
  return JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<string, unknown>;
}

function storedV5(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 5,
    createdBy: "user_2abc",
    createdAt: "2026-12-01T06:00:00.000Z",
    updatedAt: "2026-12-01T06:00:00.000Z",
    barcode: "5449000000996",
    name: "Coca-Cola 2L",
    size: "2L",
    qty: 12,
    buy: 18.5,
    sell: 24.99,
    expiry: "2026-12-20",
    note: "",
    category: "Drinks",
    ...overrides,
  };
}

function storedV4(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 4,
    createdBy: "user_2abc",
    createdAt: "2026-12-01T06:00:00.000Z",
    updatedAt: "2026-12-01T06:00:00.000Z",
    barcode: "5449000000996",
    name: "Coca-Cola 2L",
    size: "2L",
    qty: 12,
    buy: 18.5,
    sell: 24.99,
    expiry: "2026-12-20",
    note: "",
    ...overrides,
  };
}

describe("product v4 schema", () => {
  it("accepts a well-formed product", () => {
    const parsed = productV4Schema.safeParse(storedV4());
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
  });

  it("rejects an empty name", () => {
    expect(productV4Schema.safeParse(storedV4({ name: "" })).success).toBe(false);
  });

  it("rejects a negative or fractional quantity", () => {
    expect(productV4Schema.safeParse(storedV4({ qty: -1 })).success).toBe(false);
    expect(productV4Schema.safeParse(storedV4({ qty: 1.5 })).success).toBe(false);
  });

  it("rejects an impossible calendar date", () => {
    expect(productV4Schema.safeParse(storedV4({ expiry: "2026-13-01" })).success).toBe(false);
    expect(productV4Schema.safeParse(storedV4({ expiry: "2026-02-30" })).success).toBe(false);
    expect(productV4Schema.safeParse(storedV4({ expiry: "20-12-01" })).success).toBe(false);
  });

  it("bounds every string so one document cannot bloat a collection", () => {
    expect(productV4Schema.safeParse(storedV4({ name: "x".repeat(121) })).success).toBe(false);
    expect(productV4Schema.safeParse(storedV4({ note: "x".repeat(501) })).success).toBe(false);
    expect(productV4Schema.safeParse(storedV4({ barcode: "1".repeat(65) })).success).toBe(false);
  });

  it("no longer carries ownerId", () => {
    expect(PRODUCT_FIELDS).not.toContain("ownerId");
    expect(PRODUCT_FIELDS).toContain("createdBy");
  });

  it("keeps unknown keys rather than dropping them", () => {
    const parsed = productV4Schema.parse(storedV4({ importedFrom: "spreadsheet" }));
    expect((parsed as Record<string, unknown>)["importedFrom"]).toBe("spreadsheet");
  });
});

describe("product v3 -> v4", () => {
  it("accepts the committed v3 fixture as generation 3", () => {
    const parsed = productV3Schema.safeParse(v3Fixture());
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
  });

  it("renames ownerId to createdBy without losing authorship", () => {
    const product = upcastProduct(v3Fixture());

    expect(product.schemaVersion).toBe(PRODUCT_SCHEMA_VERSION);
    expect(product.createdBy).toBe("user_2abc");
    expect(product["ownerId"]).toBeUndefined();
  });

  it("keeps every shelf field exactly as stored", () => {
    const fixture = v3Fixture();
    const product = upcastProduct(fixture);

    for (const field of ["barcode", "name", "size", "qty", "buy", "sell", "expiry", "note"]) {
      expect(product[field as keyof typeof product]).toEqual(fixture[field]);
    }
    expect(product.createdAt).toBe(fixture["createdAt"]);
    expect(product.updatedAt).toBe(fixture["updatedAt"]);
  });

  it("bumps exactly one generation", () => {
    const step = productUpcasters[3];
    expect(step).toBeTypeOf("function");
    expect(step?.({ ...v3Fixture(), schemaVersion: 3 }).schemaVersion).toBe(4);
  });

  it("is pure: the stored document is untouched", () => {
    const fixture = v3Fixture();
    const snapshot = structuredClone(fixture);
    upcastProduct(fixture);
    expect(fixture).toEqual(snapshot);
  });

  it("is idempotent on an already-migrated product", () => {
    const once = upcastProduct(v3Fixture());
    expect(upcastProduct(once)).toEqual(once);
  });

  it("fails loudly when a v3 document has no authorship to inherit", () => {
    const orphan = v3Fixture();
    delete orphan["ownerId"];
    expect(() => upcastProduct(orphan)).toThrow();
  });
});

describe("upcastProduct version handling", () => {
  it("accepts the current generation", () => {
    expect(upcastProduct(storedV5()).schemaVersion).toBe(PRODUCT_SCHEMA_VERSION);
  });

  it("refuses a generation newer than this build", () => {
    expect(() =>
      upcastProduct(storedV5({ schemaVersion: PRODUCT_SCHEMA_VERSION + 1 })),
    ).toThrow(UnknownProductGenerationError);
  });

  it("refuses a generation below the product floor", () => {
    expect(() =>
      upcastProduct(storedV5({ schemaVersion: MIN_SUPPORTED_PRODUCT_SCHEMA_VERSION - 1 })),
    ).toThrow(UnknownProductGenerationError);
  });

  it("refuses an unversioned product", () => {
    const { schemaVersion: _dropped, ...unversioned } = storedV5();
    expect(() => upcastProduct(unversioned)).toThrow(MissingSchemaVersionError);
  });

  it("refuses non-object input", () => {
    for (const bad of [null, undefined, [], "x", 7]) {
      expect(() => upcastProduct(bad)).toThrow(ContractError);
    }
  });
});