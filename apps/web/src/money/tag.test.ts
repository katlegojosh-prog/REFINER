import { describe, expect, it } from "vitest";

import type { MarkdownRecord, Product } from "../data/types";
import {
  TAGS_PER_SHEET,
  markdownTag,
  savingText,
  tagSheets,
} from "./tag";

function product(): Product {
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
    expiry: "2026-12-20",
    note: "",
    createdBy: "uid_owner",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
  };
}

function markdown(): MarkdownRecord {
  return {
    id: "p1",
    productId: "p1",
    oldSell: 21.99,
    newSell: 16.49,
    at: "2026-12-11T09:00:00.000Z",
    createdBy: "uid_owner",
  };
}

describe("a markdown tag", () => {
  it("shows the old price, the new price and the start date", () => {
    const tag = markdownTag(product(), markdown(), "Sediba Express", "ZAR");

    expect(tag.name).toBe("Clover Full Cream Milk");
    expect(tag.size).toBe("1L");
    expect(tag.oldPrice).toBe("R21.99");
    expect(tag.newPrice).toBe("R16.49");
    expect(tag.from).toBe("From 11 Dec");
    expect(tag.footer).toBe("Near its date. Please use first.");
    expect(tag.shopName).toBe("Sediba Express");
  });

  it("fits six tags on one sheet, then starts a second sheet", () => {
    const base = markdownTag(product(), markdown(), "Sediba Express", "ZAR");
    const six = Array.from({ length: 6 }, (_, index) => ({
      ...base,
      id: `p${String(index)}`,
    }));
    const seven = [...six, { ...base, id: "p7" }];

    expect(TAGS_PER_SHEET).toBe(6);
    expect(tagSheets(six)).toHaveLength(1);
    expect(tagSheets(six)[0]).toHaveLength(6);
    expect(tagSheets(seven)).toHaveLength(2);
    expect(tagSheets(seven)[1]).toHaveLength(1);
  });

  it("says the saving only when it is whole money", () => {
    expect(savingText(21.99, 16.99, "ZAR")).toBe("Save R5.00");
    expect(savingText(21.99, 16.49, "ZAR")).toBeNull();
    expect(savingText(16.49, 21.99, "ZAR")).toBeNull();
  });
});
