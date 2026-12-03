import type {
  MemberRole,
  MemberV4,
  ProductInput,
  ProductV4,
  StoreV4,
} from "@refiner/contract";

/** A stored document plus the id the store assigned. */
export type Store = StoreV4 & { id: string };
export type Member = MemberV4 & { id: string };
export type Product = ProductV4 & { id: string };

export type { MemberRole, ProductInput };

export type Unsubscribe = () => void;

/**
 * The app's only data boundary: two adapters (Firestore, localStorage) behind
 * one interface. Both write documents built by the contract's builders, so the
 * generation guard holds in both modes and the rules hold in one.
 */
export interface ShopRepository {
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

  watchProducts(
    storeId: string,
    onData: (products: Product[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe;

  addMember(storeId: string, uid: string, role: MemberRole, addedBy: string): Promise<void>;
  setMemberRole(storeId: string, member: Member, role: MemberRole): Promise<void>;
  removeMember(storeId: string, member: Member): Promise<void>;

  createProduct(storeId: string, createdBy: string, input: ProductInput): Promise<void>;
  updateProduct(storeId: string, product: Product, input: ProductInput): Promise<void>;
  removeProduct(storeId: string, product: Product): Promise<void>;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/** Soonest expiry first, then name — the order the shelf is worked in. */
export function byExpiry(a: Product, b: Product): number {
  return a.expiry.localeCompare(b.expiry) || a.name.localeCompare(b.name);
}
