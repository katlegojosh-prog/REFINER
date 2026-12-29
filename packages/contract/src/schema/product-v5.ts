import { z } from "zod";

import { parseCalendarDate } from "../domain/expiry.js";

/**
 * Generation 5 product: the current shape, includes `category`.
 *
 * What changed from v4:
 * - `category` is now a required field (no longer has `.default("")`)
 *   because all documents have been upcast from v4, which defaulted it to "".
 * - The upcaster `productV4ToV5` fills in `""` for any document that missed the
 *   field, so the stored value is always explicit.
 *
 * Never edit this file once released. The next shape gets `product-v6.ts`.
 */
export const productV5Schema = z
  .object({
    schemaVersion: z.literal(5),
    createdBy: z.string().min(1).max(128),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
    barcode: z.string().max(64),
    name: z.string().min(1).max(120),
    size: z.string().max(40),
    category: z.string().max(40),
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

export type ProductV5 = z.infer<typeof productV5Schema>;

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