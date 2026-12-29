import { z } from "zod";

/**
 * Generation 3 of a record.
 *
 * The record shape is unchanged from v2. Generation 3 is a *scope* generation:
 * the contract grew a second document type (`products`, see `product-v3.ts`),
 * so the generation counter moved even though no record field changed. That is
 * why the v2 -> v3 upcaster only bumps the version — a scope generation must
 * still be walkable, or a v2 document would be unreadable by a v3 build.
 *
 * Never edit this file once released. The next record shape gets `v4.ts`.
 */
export const recordV3Schema = z
  .object({
    schemaVersion: z.literal(3),
    title: z.string().min(1),
    body: z.string(),
    bodyFormat: z.enum(["markdown", "plain"]),
    tags: z.array(z.string()),
    ownerId: z.string().min(1),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
  })
  .catchall(z.unknown());

export type RecordV3 = z.infer<typeof recordV3Schema>;
