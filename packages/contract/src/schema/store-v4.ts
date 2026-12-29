import { z } from "zod";

/**
 * Generation 4 store: the tenant every other document hangs off.
 *
 * `ownerId` is the single source of truth for who owns the shop. There is no
 * membership document for the owner — deriving the role from this field is
 * what makes "the creator is automatically a full owner" true without a
 * bootstrap write that could fail, and without two places that can disagree.
 */
export const storeV4Schema = z
  .object({
    schemaVersion: z.literal(4),
    ownerId: z.string().min(1).max(128),
    name: z.string().min(1).max(80),
    currency: z.string().length(3),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
  })
  .catchall(z.unknown());

export type StoreV4 = z.infer<typeof storeV4Schema>;

export const STORE_FIELDS = [
  "createdAt",
  "currency",
  "name",
  "ownerId",
  "schemaVersion",
  "updatedAt",
] as const;
