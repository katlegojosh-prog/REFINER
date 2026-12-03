import {
  MEMBER_SCHEMA_VERSION,
  PRODUCT_SCHEMA_VERSION,
  STORE_SCHEMA_VERSION,
} from "../current.js";
import type { MemberRole, MemberV4 } from "../schema/member-v4.js";
import type { ProductV4 } from "../schema/product-v4.js";
import type { StoreV4 } from "../schema/store-v4.js";
import type { ProductInput } from "./productDoc.js";
import { normaliseProductInput } from "./productDoc.js";

/* ------------------------------------------------------------------ stores */

export type StoreInput = { name: string; currency?: string };

export const DEFAULT_CURRENCY = "ZAR";

/**
 * A new store is owned by whoever created it. That is the whole of the
 * "admin is automatically a full owner" rule: no second write to make the
 * owner a member, so there is nothing that can half-succeed.
 */
export function createStoreDocument(
  input: StoreInput,
  { ownerId, now }: { ownerId: string; now: string },
): StoreV4 {
  const currency = (input.currency ?? DEFAULT_CURRENCY).toUpperCase().slice(0, 3);
  return {
    schemaVersion: STORE_SCHEMA_VERSION,
    ownerId,
    name: input.name.trim().slice(0, 80) || "My store",
    currency: /^[A-Z]{3}$/.test(currency) ? currency : DEFAULT_CURRENCY,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateStoreDocument(
  existing: StoreV4,
  input: StoreInput,
  { now }: { now: string },
): StoreV4 {
  const currency = (input.currency ?? existing.currency).toUpperCase().slice(0, 3);
  return {
    ...existing,
    name: input.name.trim().slice(0, 80) || existing.name,
    currency: /^[A-Z]{3}$/.test(currency) ? currency : existing.currency,
    updatedAt: now,
  };
}

/* ----------------------------------------------------------------- members */

/**
 * Note what is missing: `role` is constrained to manager/staff. There is no
 * path from this function to ownership.
 */
export function createMemberDocument(
  input: { uid: string; role: MemberRole },
  { addedBy, now }: { addedBy: string; now: string },
): MemberV4 {
  return {
    schemaVersion: MEMBER_SCHEMA_VERSION,
    uid: input.uid.trim().slice(0, 128),
    role: input.role,
    addedBy,
    createdAt: now,
    updatedAt: now,
  };
}

export function changeMemberRole(
  existing: MemberV4,
  role: MemberRole,
  { now }: { now: string },
): MemberV4 {
  return { ...existing, role, updatedAt: now };
}

/* ---------------------------------------------------------------- products */

export type ProductOwner = { readonly createdBy: string; readonly now: string };

export function createStoreProduct(
  input: ProductInput,
  { createdBy, now }: ProductOwner,
): ProductV4 {
  return {
    ...normaliseProductInput(input),
    schemaVersion: PRODUCT_SCHEMA_VERSION,
    createdBy,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateStoreProduct(
  existing: Pick<ProductV4, "createdBy" | "createdAt" | "schemaVersion">,
  input: ProductInput,
  { now }: { now: string },
): ProductV4 {
  return {
    ...normaliseProductInput(input),
    schemaVersion: existing.schemaVersion,
    createdBy: existing.createdBy,
    createdAt: existing.createdAt,
    updatedAt: now,
  };
}
