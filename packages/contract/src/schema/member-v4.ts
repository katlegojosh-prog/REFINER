import { z } from "zod";

/**
 * Generation 4 membership: a manager or staff grant inside a store.
 *
 * Deliberately excludes `owner`. Ownership is derived from
 * `stores/{storeId}.ownerId`, so a membership document can never grant it —
 * which removes a whole class of privilege-escalation bug: there is no
 * document a client could write to make itself the owner.
 *
 * The document id is the member's uid, and `uid` repeats it so rules can check
 * both without trusting one.
 */
export const memberRoleSchema = z.enum(["manager", "staff"]);

export type MemberRole = z.infer<typeof memberRoleSchema>;

export const memberV4Schema = z
  .object({
    schemaVersion: z.literal(4),
    uid: z.string().min(1).max(128),
    role: memberRoleSchema,
    addedBy: z.string().min(1).max(128),
    createdAt: z.string().min(1),
    updatedAt: z.string().min(1),
  })
  .catchall(z.unknown());

export type MemberV4 = z.infer<typeof memberV4Schema>;

export const MEMBER_FIELDS = [
  "addedBy",
  "createdAt",
  "role",
  "schemaVersion",
  "uid",
  "updatedAt",
] as const;
