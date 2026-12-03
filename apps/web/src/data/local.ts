import {
  changeMemberRole,
  createMemberDocument,
  createStoreDocument,
  createStoreProduct,
  upcastMember,
  upcastProduct,
  upcastStore,
  updateStoreProduct,
  type MemberRole,
  type ProductInput,
} from "@refiner/contract";

import {
  byExpiry,
  type Member,
  type Product,
  type ShopRepository,
  type Store,
} from "./types";

const KEY = "refiner.shop.v4";

type Database = {
  stores: Store[];
  members: Record<string, Member[]>;
  products: Record<string, Product[]>;
};

type Listener = () => void;

const listeners = new Set<Listener>();

function blank(): Database {
  return { stores: [], members: {}, products: {} };
}

function read(): Database {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return blank();
    const parsed = JSON.parse(raw) as Partial<Database>;
    return {
      stores: Array.isArray(parsed.stores) ? parsed.stores : [],
      members: parsed.members ?? {},
      products: parsed.products ?? {},
    };
  } catch {
    return blank();
  }
}

function write(db: Database): void {
  window.localStorage.setItem(KEY, JSON.stringify(db));
  for (const listener of listeners) listener();
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `local_${String(Date.now())}_${Math.random().toString(16).slice(2)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function dateFromToday(offset: number): string {
  const today = new Date();
  const target = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset),
  );
  return target.toISOString().slice(0, 10);
}

function demoLines(): ProductInput[] {
  return [
    { barcode: "6001240100011", name: "Clover Full Cream Milk", size: "1L", qty: 6, buy: 15.99, sell: 21.99, expiry: dateFromToday(1), note: "Chilled aisle" },
    { barcode: "6001240100028", name: "Albany Superior White Bread", size: "700g", qty: 3, buy: 12.5, sell: 17.99, expiry: dateFromToday(2), note: "" },
    { barcode: "6001240100035", name: "Lancewood Double Cream Yoghurt", size: "1kg", qty: 1, buy: 28, sell: 39.99, expiry: dateFromToday(4), note: "Check date daily" },
    { barcode: "6001240100042", name: "Rhodes Tomato Sauce", size: "700ml", qty: 4, buy: 22, sell: 32.99, expiry: dateFromToday(-1), note: "Pull from shelf" },
    { barcode: "6001240100059", name: "Koo Baked Beans in Tomato", size: "410g", qty: 9, buy: 11.2, sell: 16.49, expiry: dateFromToday(300), note: "" },
    { barcode: "6001240100066", name: "Coca-Cola Original", size: "2L", qty: 12, buy: 18.5, sell: 24.99, expiry: dateFromToday(120), note: "" },
    { barcode: "6001240100073", name: "Brummer Wood Filler", size: "250g", qty: 2, buy: 34, sell: 49.99, expiry: dateFromToday(45), note: "Hardware shelf" },
    { barcode: "6001240100080", name: "Sunlight Dishwashing Liquid", size: "750ml", qty: 5, buy: 24.9, sell: 34.99, expiry: dateFromToday(200), note: "" },
  ];
}

/**
 * Seed exactly one demo store, owned by the demo user, with a manager so the
 * role gating can be seen rather than described.
 */
function ensureSeeded(uid: string): void {
  const db = read();
  if (db.stores.length > 0) return;

  const now = nowIso();
  const storeId = newId();
  const store: Store = { ...createStoreDocument({ name: "Sediba Express" }, { ownerId: uid, now }), id: storeId };

  db.stores.push(store);
  db.members[storeId] = [
    { ...createMemberDocument({ uid: "demo_manager", role: "manager" }, { addedBy: uid, now }), id: "demo_manager" },
    { ...createMemberDocument({ uid: "demo_staff", role: "staff" }, { addedBy: uid, now }), id: "demo_staff" },
  ];
  db.products[storeId] = demoLines().map((input) => ({
    ...createStoreProduct(input, { createdBy: uid, now }),
    id: newId(),
  }));

  write(db);
}

/**
 * Local demo adapter. Same generation-4 documents, same builders, same role
 * rules — only the storage differs. Exists so the app can be opened and
 * reviewed before a Firebase project does, and so the UI is testable without
 * a network.
 */
export function createLocalRepository(): ShopRepository {
  function subscribe(run: () => void): () => void {
    const listener: Listener = run;
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    kind: "local",

    async listStores(uid) {
      ensureSeeded(uid);
      const db = read();
      const owned = db.stores.filter((store) => store.ownerId === uid);
      const shared = db.stores.filter((store) =>
        (db.members[store.id] ?? []).some((member) => member.uid === uid),
      );
      const all = [...owned, ...shared.filter((store) => !owned.includes(store))];
      // Validate on the way out, exactly like the Firestore adapter.
      return all.map((entry) => ({ ...upcastStore(entry), id: entry.id }));
    },

    async createStore(uid, name) {
      const db = read();
      const document = createStoreDocument({ name }, { ownerId: uid, now: nowIso() });
      const store: Store = { ...document, id: newId() };
      db.stores.push(store);
      db.members[store.id] = [];
      db.products[store.id] = [];
      write(db);
      return store;
    },

    watchStore(storeId, onData, onError) {
      const emit = () => {
        try {
          const store = read().stores.find((entry) => entry.id === storeId) ?? null;
          onData(store ? { ...upcastStore(store), id: storeId } : null);
        } catch (error) {
          onError(error instanceof Error ? error : new Error("Unreadable store."));
        }
      };
      emit();
      return subscribe(emit);
    },

    watchMembers(storeId, onData, onError) {
      const emit = () => {
        try {
          const members = (read().members[storeId] ?? []).map((member) => ({
            ...upcastMember(member),
            id: member.id,
          }));
          onData(members.sort((a, b) => a.role.localeCompare(b.role)));
        } catch (error) {
          onError(error instanceof Error ? error : new Error("Unreadable member."));
        }
      };
      emit();
      return subscribe(emit);
    },

    watchProducts(storeId, onData, onError) {
      const emit = () => {
        try {
          const products = (read().products[storeId] ?? []).map((product) => ({
            ...upcastProduct(product),
            id: product.id,
          }));
          onData(products.sort(byExpiry));
        } catch (error) {
          onError(error instanceof Error ? error : new Error("Unreadable product."));
        }
      };
      emit();
      return subscribe(emit);
    },

    async addMember(storeId, uid, role: MemberRole, addedBy) {
      const db = read();
      const document = createMemberDocument({ uid, role }, { addedBy, now: nowIso() });
      db.members[storeId] = [
        ...(db.members[storeId] ?? []).filter((member) => member.uid !== uid),
        { ...document, id: uid },
      ];
      write(db);
    },

    async setMemberRole(storeId, member, role) {
      const db = read();
      db.members[storeId] = (db.members[storeId] ?? []).map((entry) =>
        entry.id === member.id
          ? { ...changeMemberRole(member, role, { now: nowIso() }), id: entry.id }
          : entry,
      );
      write(db);
    },

    async removeMember(storeId, member) {
      const db = read();
      db.members[storeId] = (db.members[storeId] ?? []).filter(
        (entry) => entry.id !== member.id,
      );
      write(db);
    },

    async createProduct(storeId, createdBy, input) {
      const db = read();
      const product = {
        ...createStoreProduct(input, { createdBy, now: nowIso() }),
        id: newId(),
      };
      db.products[storeId] = [...(db.products[storeId] ?? []), product];
      write(db);
    },

    async updateProduct(storeId, product, input) {
      const db = read();
      db.products[storeId] = (db.products[storeId] ?? []).map((entry) =>
        entry.id === product.id
          ? { ...updateStoreProduct(product, input, { now: nowIso() }), id: entry.id }
          : entry,
      );
      write(db);
    },

    async removeProduct(storeId, product) {
      const db = read();
      db.products[storeId] = (db.products[storeId] ?? []).filter(
        (entry) => entry.id !== product.id,
      );
      write(db);
    },
  };
}
