import { z } from "zod";

import { parseCalendarDate } from "../domain/expiry.js";

/**
 * Generation 4 product: a shelf line inside `stores/{storeId}/products/{id}`.
 *
 * What changed from v3, and why:
 *
 * - `ownerId` became `createdBy`. Stock belongs to the **store**, not to the
 *   person who typed it in; with several staff on one shelf, "owner" was the
 *   wrong word and would have become a permissions bug the first time someone
 *   tried to gate an edit on it.
 * - The store is carried by the document path, so there is deliberately no
 *   `storeId` field to drift out of sync with where the document lives.
 *
 * Never edit this file once released. The next shape gets `product-v5.ts`.
 */
export const productV4Schema = z
  .object({
    schemaVersion: z.literal(4),
    createdBy: z.string().min(1).max(128),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
    barcode: z.string().max(64),
    name: z.string().min(1).max(120),
    size: z.string().max(40),
    // Added after the first release, so it defaults for an older document.
    category: z.string().max(40).default(""),
    qty: z.number().int().min(0).max(100_000),
    buy: z.number().min(0).max(1_000_000),
    sell: z.number().min(0).max(1_000_000),
    expiry: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "expiry must be YYYY-MM-DD")
      .refine((value) => parseCalendarDate(value) !== null, {
        message: "expiry must be a real calendar date",
      }),
    note: z.string().max(500),
  })
  .catchall(z.unknown());

export type ProductV4 = z.infer<typeof productV4Schema>;

/** The exact key set `firestore.rules` permits on write. Drift is a test failure. */
export const PRODUCT_FIELDS = [
  "barcode",
  "buy",
  "category",
  "createdAt",
  "createdBy",
  "expiry",
  "name",
  "note",
  "qty",
  "schemaVersion",
  "sell",
  "size",
  "updatedAt",
] as const;
