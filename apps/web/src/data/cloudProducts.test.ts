import { describe, expect, it } from "vitest";

import {
  CLOUD_STATUS_TRASHED,
  hasNoPrice,
  rowFields,
  rowToProduct,
  type ProductRow,
} from "./cloudProducts";

const ROW: ProductRow = {
  id: "9f1c2f3e-0000-4000-8000-000000000001",
  name: "Clover Full Cream Milk",
  barcode: "6001240100011",
  quantity: 6,
  expiry_date: "2026-12-20",
  status: "in-stock",
  size: "1L",
  price: 21.99,
  category: "Dairy",
  created_by: "user-1",
  updated_by: null,
};

describe("cloud products", () => {
  it("shows a row as a shelf line, and hides a trashed one", () => {
    const product = rowToProduct(ROW);
    expect(product?.id).toBe(ROW.id);
    expect(product?.name).toBe(ROW.name);
    expect(product?.qty).toBe(6);
    expect(product?.expiry).toBe("2026-12-20");
    expect(product?.size).toBe("1L");
    expect(product?.sell).toBe(21.99);
    expect(product?.category).toBe("Dairy");
    expect(product && hasNoPrice(product)).toBe(false);

    expect(rowToProduct({ ...ROW, status: CLOUD_STATUS_TRASHED })).toBeNull();
  });

  it("keeps a missing price empty instead of nought", () => {
    const product = rowToProduct({ ...ROW, price: null, category: null });
    expect(product && hasNoPrice(product)).toBe(true);
    expect(product?.category).toBe("");
  });

  it("writes price and category, and never sends store_id", () => {
    const fields = rowFields({
      barcode: "6001240100011",
      name: "Clover Full Cream Milk",
      size: "1L",
      category: "Dairy",
      qty: 4,
      buy: 15.99,
      sell: 21.99,
      expiry: "2026-12-21",
      note: "",
    });
    expect(fields).toEqual({
      name: "Clover Full Cream Milk",
      barcode: "6001240100011",
      quantity: 4,
      expiry_date: "2026-12-21",
      size: "1L",
      price: 21.99,
      category: "Dairy",
    });
    expect("store_id" in fields).toBe(false);
  });

  it("leaves photo out when it is undefined", () => {
    const fields = rowFields({
      barcode: "",
      name: "Milk",
      size: "",
      category: "",
      qty: 1,
      buy: 0,
      sell: 0,
      expiry: "",
      note: "",
      photo: undefined,
    });
    expect(Object.prototype.hasOwnProperty.call(fields, "photo")).toBe(false);
  });

  it("clears photo when it is null", () => {
    const fields = rowFields({
      barcode: "",
      name: "Milk",
      size: "",
      category: "",
      qty: 1,
      buy: 0,
      sell: 0,
      expiry: "",
      note: "",
      photo: null,
    });
    expect(fields).toMatchObject({ photo: null });
  });
});
