import { z } from "zod";

/**
 * Generation 1 of a record.
 *
 * Deliberately lenient in two ways, both on purpose:
 *
 * - `.catchall(z.unknown())` keeps fields this generation never knew about.
 *   A v1 document may carry keys written by a tool or a later backfill; the
 *   contract must not silently drop them, or a round-trip through an older
 *   reader becomes data loss.
 * - timestamps are validated as strings, not as a format. Format is enforced
 *   on write, by whatever adapter converts to the storage representation.
 *
 * Records are immutable across generations: nothing below is ever edited to
 * describe a newer shape. Add a sibling file instead.
 */
export const recordV1Schema = z
  .object({
    schemaVersion: z.literal(1),
    title: z.string().min(1),
    body: z.string(),
    ownerId: z.string().min(1),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
  })
  .catchall(z.unknown());

export type RecordV1 = z.infer<typeof recordV1Schema>;
