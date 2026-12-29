import { z } from "zod";

/**
 * Generation 2 of a record.
 *
 * Adds `bodyFormat` and `tags`. Both have defaults applied by the v1 -> v2
 * upcaster, so a document that has never been rewritten still validates here
 * after `upcast()`. Kept `.catchall(z.unknown())` for the same carry-forward
 * reason as v1.
 */
export const recordV2Schema = z
  .object({
    schemaVersion: z.literal(2),
    title: z.string().min(1),
    body: z.string(),
    bodyFormat: z.enum(["markdown", "plain"]),
    tags: z.array(z.string()),
    ownerId: z.string().min(1),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
  })
  .catchall(z.unknown());

export type RecordV2 = z.infer<typeof recordV2Schema>;

export const recordBodyFormats = ["markdown", "plain"] as const;
