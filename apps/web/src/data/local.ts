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
  emptyPlanogram,
  normalisePlan,
  setSlot,
  sizeLabel,
  type Planogram,
} from "../planogram/plan";
import { assertMemberEditable } from "../lib/team";
import {
  byExpiry,
  type MarkdownRecord,
  type Member,
  type Product,
  type ShopRepository,
  type Store,
  type WasteRecord,
} from "./types";

const KEY = "refiner.shop.v4";

type Database = {
  stores: Store[];
  members: Record<string, Member[]>;
  products: Record<string, Product[]>;
  waste: Record<string, WasteRecord[]>;
  markdowns: Record<string, MarkdownRecord[]>;
  plans: Record<string, Planogram>;
};

type Listener = () => void;

const listeners = new Set<Listener>();

function blank(): Database {
  return { stores: [], members: {}, products: {}, waste: {}, markdowns: {}, plans: {} };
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
      // Older demo data has neither; both default to empty.
      waste: parsed.waste ?? {},
      markdowns: parsed.markdowns ?? {},
      plans: parsed.plans ?? {},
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

/**
 * Fridge 1 is the Coca-Cola range: four lines on the 300 ml row and four on the
 * 440 ml row, like the owner's drawing. The other rows and the other seven
 * fridges start empty. The plan carries the names and sizes itself, so a demo
 * line reads right even where the stock line is not the same one.
 */
const COKE_LINES = [
  "Coke Original",
  "Coke No Sugar",
  "Coke Light",
  "Coke No Caffeine",
];

function demoPlanogram(): Planogram {
  return [1, 2].reduce(
    (plan, row) =>
      COKE_LINES.reduce(
        (next, name, index) =>
          setSlot(next, 1, {
            row,
            position: index + 1,
            productId: "",
            name,
            size: sizeLabel(row),
            facings: 1,
            unitsPerFacing: 1,
          }),
        plan,
      ),
    emptyPlanogram(),
  );
}

function demoLines(): ProductInput[] {
  return [
    { barcode: "6001240100011", name: "Clover Full Cream Milk", size: "1L", category: "Dairy", qty: 6, buy: 15.99, sell: 21.99, expiry: dateFromToday(1), note: "Chilled aisle" },
    { barcode: "6001240100028", name: "Albany Superior White Bread", size: "700g", category: "Bakery", qty: 3, buy: 12.5, sell: 17.99, expiry: dateFromToday(2), note: "" },
    { barcode: "6001240100035", name: "Lancewood Double Cream Yoghurt", size: "1kg", category: "Dairy", qty: 1, buy: 28, sell: 39.99, expiry: dateFromToday(4), note: "Check date daily" },
    { barcode: "6001240100042", name: "Rhodes Tomato Sauce", size: "700ml", category: "Other", qty: 4, buy: 22, sell: 32.99, expiry: dateFromToday(-1), note: "Pull from shelf" },
    { barcode: "6001240100059", name: "Koo Baked Beans in Tomato", size: "410g", category: "Other", qty: 9, buy: 11.2, sell: 16.49, expiry: dateFromToday(300), note: "" },
    { barcode: "6001240100066", name: "Coca-Cola Original", size: "2L", category: "Drinks", qty: 12, buy: 18.5, sell: 24.99, expiry: dateFromToday(120), note: "" },
    { barcode: "6001240100073", name: "Brummer Wood Filler", size: "250g", category: "Household", qty: 2, buy: 34, sell: 49.99, expiry: dateFromToday(45), note: "Hardware shelf" },
    { barcode: "6001240100080", name: "Sunlight Dishwashing Liquid", size: "750ml", category: "Household", qty: 5, buy: 24.9, sell: 34.99, expiry: dateFromToday(200), note: "" },
  ];
}

/**
 * Seed exactly one demo store, owned by the demo user, with a manager so the
 * role gating can be seen rather than described.
 */
function ensureSeeded(uid: string): void {
  // A demo switch for the first-run screen: with nothing seeded, the setup
  // screen is reachable exactly as it is on a fresh real account.
  try {
    if (window.localStorage.getItem("merchant.demo.skipSeed") === "1") return;
  } catch {
    // A blocked store cannot hold the switch either; seed as usual.
  }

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
  db.plans[storeId] = demoPlanogram();

  write(db);
}

/**
 * Local demo adapter. Same generation-4 documents, same builders, same role
 * rules — only the storage differs. Exists so the app can be opened and
 * reviewed before a Firebase project does, and so the UI is testable without
 * a network.
 */
export function createLocalRepository(options: { seed?: boolean } = {}): ShopRepository {
  // The signed-in app loads the shop's own shelf; only the demo seeds one.
  const seed = options.seed !== false;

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
      if (seed) ensureSeeded(uid);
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
      const store = db.stores.find((entry) => entry.id === storeId);
      assertMemberEditable(store?.ownerId ?? "", member);
      db.members[storeId] = (db.members[storeId] ?? []).map((entry) =>
        entry.id === member.id
          ? { ...changeMemberRole(member, role, { now: nowIso() }), id: entry.id }
          : entry,
      );
      write(db);
    },

    async removeMember(storeId, member) {
      const db = read();
      const store = db.stores.find((entry) => entry.id === storeId);
      assertMemberEditable(store?.ownerId ?? "", member);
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
      // Upcast legacy v4 product to v5 before writing
      const upcastedProduct = upcastProduct(product);
      const db = read();
      db.products[storeId] = (db.products[storeId] ?? []).map((entry) =>
        entry.id === upcastedProduct.id
          ? { ...updateStoreProduct(upcastedProduct, input, { now: nowIso() }), id: entry.id }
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

    async restoreProduct(storeId, product) {
      const db = read();
      const others = (db.products[storeId] ?? []).filter(
        (entry) => entry.id !== product.id,
      );
      db.products[storeId] = [...others, product].sort(byExpiry);
      write(db);
    },

    async restoreMember(storeId, member) {
      const db = read();
      const others = (db.members[storeId] ?? []).filter(
        (entry) => entry.id !== member.id,
      );
      db.members[storeId] = [...others, member];
      write(db);
    },

    watchWaste(storeId, onData, onError) {
      const emit = () => {
        try {
          const records = (read().waste[storeId] ?? []).slice();
          onData(records.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        } catch (error) {
          onError(error instanceof Error ? error : new Error("Unreadable waste."));
        }
      };
      emit();
      return subscribe(emit);
    },

    async addWaste(storeId, record) {
      const db = read();
      const id = newId();
      db.waste[storeId] = [...(db.waste[storeId] ?? []), { ...record, id }];
      write(db);
      return id;
    },

    async removeWaste(storeId, recordId) {
      const db = read();
      db.waste[storeId] = (db.waste[storeId] ?? []).filter(
        (entry) => entry.id !== recordId,
      );
      write(db);
    },

    watchMarkdowns(storeId, onData, onError) {
      const emit = () => {
        try {
          onData((read().markdowns[storeId] ?? []).slice());
        } catch (error) {
          onError(
            error instanceof Error ? error : new Error("Unreadable markdowns."),
          );
        }
      };
      emit();
      return subscribe(emit);
    },

    async setMarkdown(storeId, record) {
      const db = read();
      const others = (db.markdowns[storeId] ?? []).filter(
        (entry) => entry.productId !== record.productId,
      );
      db.markdowns[storeId] = [...others, record];
      write(db);
    },

    async removeMarkdown(storeId, productId) {
      const db = read();
      db.markdowns[storeId] = (db.markdowns[storeId] ?? []).filter(
        (entry) => entry.productId !== productId,
      );
      write(db);
    },

    watchPlanogram(storeId, onData, onError) {
      const emit = () => {
        try {
          onData(normalisePlan(read().plans[storeId]));
        } catch (error) {
          onError(error instanceof Error ? error : new Error("Unreadable planogram."));
        }
      };
      emit();
      return subscribe(emit);
    },

    async savePlanogram(storeId, plan) {
      const db = read();
      db.plans[storeId] = normalisePlan(plan);
      write(db);
    },
  };
}
