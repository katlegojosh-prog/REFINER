import { z } from "zod";

import { parseCalendarDate } from "../domain/expiry.js";

/**
 * Generation 3 product: one stock line on a shelf.
 *
 * Products arrive with generation 3, so there is no older product shape to
 * upcast from. When this shape changes, add `product-v4.ts` and an upcaster —
 * never widen this file.
 *
 * Money is stored as a plain number in the store's currency (ZAR here). It is
 * rounded to two decimals on write by `normaliseProductInput`, not here: the
 * schema describes storage, the normaliser describes intent.
 *
 * `.catchall(z.unknown())` carries forward keys written by other tools, per
 * rule 6 in AGENTS.md. Writes are still strict — `firestore.rules` rejects any
 * key outside `PRODUCT_FIELDS`.
 */
export const productV3Schema = z
  .object({
    schemaVersion: z.literal(3),
    ownerId: z.string().min(1),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
    barcode: z.string().max(64),
    name: z.string().min(1).max(120),
    size: z.string().max(40),
    qty: z.number().int().min(0).max(100_000),
    buy: z.number().min(0).max(1_000_000),
    sell: z.number().min(0).max(1_000_000),
    /**
     * Calendar date, `YYYY-MM-DD`. A string so a shelf label round-trips.
     * The regex alone would accept 2026-13-01, so the day is checked for real.
     */
    expiry: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "expiry must be YYYY-MM-DD")
      .refine((value) => parseCalendarDate(value) !== null, {
        message: "expiry must be a real calendar date",
      }),
    note: z.string().max(500),
  })
  .catchall(z.unknown());

export type ProductV3 = z.infer<typeof productV3Schema>;

/**
 * The exact key set a product document may contain. `firestore.rules` enforces
 * the same list with `hasOnly`; `rules.contract.test.ts` asserts the two agree,
 * so adding a field here without adding it to the rules is a test failure.
 */
export const PRODUCT_FIELDS = [
  "barcode",
  "buy",
  "createdAt",
  "expiry",
  "name",
  "note",
  "ownerId",
  "qty",
  "schemaVersion",
  "sell",
  "size",
  "updatedAt",
] as const;
