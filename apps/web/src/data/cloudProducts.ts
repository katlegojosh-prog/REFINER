import {
  createStoreProduct,
  normaliseProductInput,
  type ProductInput,
} from "@refiner/contract";

import type { Product } from "./types";

/**
 * One row of public.products. The table is fixed: the app maps onto it and
 * never adds a column.
 */
export type ProductRow = {
  id: string;
  name: string;
  barcode: string | null;
  quantity: number;
  expiry_date: string | null;
  status: string | null;
  size: string | null;
  price: number | null;
  category: string | null;
  photo?: string | null;
  created_by: string | null;
  updated_by: string | null;
};

/** A line the shop has cleared. The row stays, the shelf does not show it. */
export const CLOUD_STATUS_TRASHED = "trashed";
/** The status a line has while it is on the shelf. Undo puts it back here. */
export const CLOUD_STATUS_IN_STOCK = "in-stock";

/** True when the shop's row came with no price, so no price may be shown. */
export function hasNoPrice(product: Product): boolean {
  return (product as Product & { priceUnknown?: boolean }).priceUnknown === true;
}

/**
 * The columns the app writes on insert and update. There is no store_id: the
 * table fills it from the signed-in person's shop.
 */
export function rowFields(input: ProductInput) {
  return {
    name: input.name,
    barcode: input.barcode,
    quantity: input.qty,
    expiry_date: input.expiry,
    size: input.size,
    price: input.sell,
    category: input.category,
    ...(input.photo === undefined ? {} : { photo: input.photo }),
  };
}

/** A cloud row as a shelf line, or null when the line is cleared. */
export function rowToProduct(row: ProductRow): Product | null {
  if (row.status === CLOUD_STATUS_TRASHED) return null;
  if (!row.name || !row.name.trim()) return null;

  // An empty price column is not a price of nought: the line keeps no number,
  // and the screens leave the price out instead of printing 0.00.
  const price = typeof row.price === "number" && Number.isFinite(row.price)
    ? row.price
    : null;

  const document = createStoreProduct(
    normaliseProductInput({
      barcode: row.barcode ?? "",
      name: row.name,
      size: row.size ?? "",
      category: row.category ?? "",
      qty: row.quantity ?? 0,
      buy: 0,
      sell: price ?? 0,
      expiry: row.expiry_date ?? "",
      note: "",
      ...(row.photo ? { photo: row.photo } : {}),
    }),
    { createdBy: row.created_by ?? "shop", now: new Date().toISOString() },
  );

  return { ...document, id: row.id, ...(price === null ? { priceUnknown: true } : {}) };
}
