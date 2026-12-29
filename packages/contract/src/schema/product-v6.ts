import { z } from "zod";

import { parseCalendarDate } from "../domain/expiry.js";

/**
 * Generation 6 product: the current shape.
 *
 * What changed from v5:
 * - `expiry` may be empty. An empty string means the date is not known yet,
 *   and it is the only honest way to say "Not sure": no placeholder date is
 *   stored, so an unknown date can never turn into a red warning by accident.
 *   Every non-empty value still has to be a real calendar date.
 *
 * Never edit this file once released. The next shape gets `product-v7.ts`.
 */
export const productV6Schema = z
  .object({
    schemaVersion: z.literal(6),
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
      .max(10)
      .refine((value) => value === "" || parseCalendarDate(value) !== null, {
        message: "expiry must be empty or a real calendar date",
      }),
    note: z.string().max(500),
  })
  .catchall(z.unknown());

export type ProductV6 = z.infer<typeof productV6Schema>;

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
