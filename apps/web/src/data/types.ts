import type {
  MemberRole,
  MemberV4,
  ProductInput,
  ProductV4,
  ProductV5,
  ProductV6,
  StoreV4,
} from "@refiner/contract";

import type { Planogram } from "../planogram/plan";

/** A stored document plus the id the store assigned. */
export type Store = StoreV4 & {
  id: string;
  ownerName?: string;
  ownerLastSeenAt?: string | null;
  ownerLastLoginAt?: string | null;
};
export type Member = MemberV4 & {
  id: string;
  name?: string;
  email?: string;
  lastSeenAt?: string | null;
  lastLoginAt?: string | null;
};
export type Product = (ProductV4 | ProductV5 | ProductV6) & { id: string };

export type { MemberRole, ProductInput };

export type Unsubscribe = () => void;

/** One row from the login history list. */
export type LoginHistoryEntry = {
  name: string;
  role: string;
  signedInAt: string;
  device: string;
};

/** A pending invite sent to an email address. */
export type TeamInvite = {
  id: string;
  storeId: string;
  email: string;
  role: "manager" | "staff";
  invitedBy: string;
  createdAt: string;
  acceptedAt: string | null;
  acceptedBy: string | null;
};

/** Why a line left the shelf. */
export type WasteReason = "expired" | "damaged" | "stolen" | "scan" | "other";

/**
 * One write-off. The shape matches the `waste_records` table in
 * `supabase/schema.sql`, field for field, so the two never drift.
 */
export type WasteRecord = {
  id: string;
  storeId: string;
  productId: string;
  name: string;
  quantity: number;
  reason: WasteReason;
  note: string;
  /** Cost price times quantity, or sell price when there is no cost. */
  costValue: number;
  basis: "cost" | "sell";
  createdAt: string;
  createdBy: string;
};

/**
 * A marked-down line. One per product: the product carries the new price, this
 * record keeps the old price and the date, so the tag can strike the old one.
 */
export type MarkdownRecord = {
  id: string;
  productId: string;
  oldSell: number;
  newSell: number;
  at: string;
  createdBy: string;
};

/**
 * The app's only data boundary: two adapters (Firestore, localStorage) behind
 * one interface. Both write documents built by the contract's builders, so the
 * generation guard holds in both modes and the rules hold in one.
 */
export interface ShopRepository{
  readonly kind: "firestore" | "local";

  /** Stores this user owns or is a member of. */
  listStores(uid: string): Promise<Store[]>;
  createStore(uid: string, name: string): Promise<Store>;

  watchStore(
    storeId: string,
    onData: (store: Store | null) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;

  watchMembers(
    storeId: string,
    onData: (members: Member[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;

  /** Recent sign-ins for a store. Optional; empty when unsupported. */
  listLoginHistory?(
    storeId: string,
    limit?: number,
  ): Promise<LoginHistoryEntry[]>;

  watchProducts(
    storeId: string,
    onData: (products: Product[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;

  addMember(storeId: string, uid: string, role: MemberRole, addedBy: string): Promise<void>;
  setMemberRole(storeId: string, member: Member, role: MemberRole): Promise<void>;
  removeMember(storeId: string, member: Member): Promise<void>;

  /** Pending invites for a store. Default empty until a repo supports them. */
  listPendingInvites?(storeId: string): Promise<TeamInvite[]>;
  createTeamInvite?(
    storeId: string,
    email: string,
    role: "manager" | "staff",
    invitedBy: string,
  ): Promise<string>;
  cancelTeamInvite?(storeId: string, inviteId: string): Promise<void>;
  acceptPendingInvites?(uid: string, email: string): Promise<void>;

  createProduct(storeId: string, createdBy: string, input: ProductInput): Promise<void>;
  updateProduct(storeId: string, product: Product, input: ProductInput): Promise<void>;
  removeProduct(storeId: string, product: Product): Promise<void>;

  /**
   * Put a line back exactly as it was, for undo. Same id, same fields.
   */
  restoreProduct(storeId: string, product: Product): Promise<void>;
  /** Put a member back exactly as they were, for undo. */
  restoreMember(storeId: string, member: Member): Promise<void>;

  watchWaste(
    storeId: string,
    onData: (records: WasteRecord[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  addWaste(storeId: string, record: Omit<WasteRecord, "id">): Promise<string>;
  removeWaste(storeId: string, recordId: string): Promise<void>;

  watchMarkdowns(
    storeId: string,
    onData: (records: MarkdownRecord[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  setMarkdown(storeId: string, record: MarkdownRecord): Promise<void>;
  removeMarkdown(storeId: string, productId: string): Promise<void>;

  /** The eight fridges, always a full plan even when nothing is stored. */
  watchPlanogram(
    storeId: string,
    onData: (plan: Planogram) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;
  savePlanogram(storeId: string, plan: Planogram): Promise<void>;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/** Soonest expiry first, then name — the order the shelf is worked in. */
export function byExpiry(a: Product, b: Product): number {
  return a.expiry.localeCompare(b.expiry) || a.name.localeCompare(b.name);
}
