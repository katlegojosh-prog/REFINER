import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from "firebase/firestore";

/**
 * Behavioural tests for `firestore.rules`, run against the Firestore emulator.
 *
 * `packages/contract` proves the rules *agree with TypeScript*. This proves
 * they actually allow and deny the right things — which no static check can.
 * Requires Java; run with `npm run test:rules` (it starts the emulator).
 */

const RULES = readFileSync(
  fileURLToPath(new URL("../../../firestore.rules", import.meta.url)),
  "utf8",
);

const NOW = "2026-12-03T09:00:00.000Z";
const STORE_ID = "store_sediba";

type Store = {
  schemaVersion: number;
  ownerId: string;
  name: string;
  currency: string;
  createdAt: string;
  updatedAt: string;
};

function storeDoc(ownerId: string, overrides: Partial<Store> = {}): Store {
  return {
    schemaVersion: 4,
    ownerId,
    name: "Sediba Express",
    currency: "ZAR",
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function memberDoc(uid: string, role: string, addedBy = "alice") {
  return {
    schemaVersion: 4,
    uid,
    role,
    addedBy,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function productDoc(createdBy: string, overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 4,
    createdBy,
    createdAt: NOW,
    updatedAt: NOW,
    barcode: "6001240100011",
    name: "Clover Full Cream Milk",
    size: "1L",
    qty: 4,
    buy: 15.99,
    sell: 21.99,
    expiry: "2026-12-20",
    note: "",
    ...overrides,
  };
}

function legacyProductDoc(ownerId: string) {
  return {
    schemaVersion: 3,
    ownerId,
    createdAt: NOW,
    updatedAt: NOW,
    barcode: "6001240100011",
    name: "Old Milk",
    size: "1L",
    qty: 2,
    buy: 10,
    sell: 15,
    expiry: "2026-12-20",
    note: "",
  };
}

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-refiner",
    firestore: { rules: RULES },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();

  // Seed with rules bypassed: alice owns the store, bob is a manager,
  // carol is staff, dave is a stranger.
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "stores", STORE_ID), storeDoc("alice"));
    await setDoc(doc(db, "stores", STORE_ID, "members", "bob"), memberDoc("bob", "manager"));
    await setDoc(doc(db, "stores", STORE_ID, "members", "carol"), memberDoc("carol", "staff"));
    await setDoc(
      doc(db, "stores", STORE_ID, "products", "p1"),
      productDoc("alice"),
    );
  });
});

function as(uid: string) {
  return testEnv.authenticatedContext(uid).firestore();
}

function anonymous() {
  return testEnv.unauthenticatedContext().firestore();
}

describe("authentication", () => {
  it("refuses a signed-out read of a store", async () => {
    await assertFails(getDoc(doc(anonymous(), "stores", STORE_ID)));
  });

  it("refuses a signed-out write", async () => {
    await assertFails(
      setDoc(doc(anonymous(), "stores", "new_store"), storeDoc("nobody")),
    );
  });
});

describe("store ownership", () => {
  it("lets the creator read their own store", async () => {
    await assertSucceeds(getDoc(doc(as("alice"), "stores", STORE_ID)));
  });

  it("makes the creator the owner by construction", async () => {
    await assertSucceeds(
      setDoc(doc(as("zelda"), "stores", "store_zelda"), storeDoc("zelda")),
    );
  });

  it("refuses creating a store owned by someone else", async () => {
    await assertFails(
      setDoc(doc(as("zelda"), "stores", "store_steal"), storeDoc("alice")),
    );
  });

  it("refuses a store at the wrong generation", async () => {
    await assertFails(
      setDoc(
        doc(as("zelda"), "stores", "store_old"),
        storeDoc("zelda", { schemaVersion: 3 }),
      ),
    );
  });

  it("refuses a store with a bad currency", async () => {
    await assertFails(
      setDoc(
        doc(as("zelda"), "stores", "store_bad"),
        storeDoc("zelda", { currency: "rand" }),
      ),
    );
  });

  it("refuses an outsider reading the store", async () => {
    await assertFails(getDoc(doc(as("dave"), "stores", STORE_ID)));
  });

  it("lets the owner rename but not hand over ownership", async () => {
    await assertSucceeds(
      updateDoc(doc(as("alice"), "stores", STORE_ID), {
        name: "Sediba Express 2",
        updatedAt: "2026-12-04T09:00:00.000Z",
      }),
    );

    await assertFails(
      updateDoc(doc(as("alice"), "stores", STORE_ID), { ownerId: "dave" }),
    );
  });

  it("refuses a manager renaming the store", async () => {
    await assertFails(
      updateDoc(doc(as("bob"), "stores", STORE_ID), { name: "Bob's Shop" }),
    );
  });
});

describe("team administration", () => {
  it("lets a member read the team", async () => {
    await assertSucceeds(getDocs(collection(as("carol"), "stores", STORE_ID, "members")));
  });

  it("lets the owner add a manager", async () => {
    await assertSucceeds(
      setDoc(
        doc(as("alice"), "stores", STORE_ID, "members", "erin"),
        memberDoc("erin", "manager"),
      ),
    );
  });

  it("refuses a manager adding anyone", async () => {
    await assertFails(
      setDoc(
        doc(as("bob"), "stores", STORE_ID, "members", "erin"),
        memberDoc("erin", "manager", "bob"),
      ),
    );
  });

  it("refuses an outsider adding themselves", async () => {
    await assertFails(
      setDoc(
        doc(as("dave"), "stores", STORE_ID, "members", "dave"),
        memberDoc("dave", "manager", "dave"),
      ),
    );
  });

  it("refuses the owner adding themselves as a member", async () => {
    await assertFails(
      setDoc(
        doc(as("alice"), "stores", STORE_ID, "members", "alice"),
        memberDoc("alice", "manager"),
      ),
    );
  });

  it("refuses a membership that claims ownership", async () => {
    await assertFails(
      setDoc(
        doc(as("alice"), "stores", STORE_ID, "members", "frank"),
        memberDoc("frank", "owner"),
      ),
    );
  });

  it("refuses a membership whose uid does not match its id", async () => {
    await assertFails(
      setDoc(
        doc(as("alice"), "stores", STORE_ID, "members", "frank"),
        memberDoc("someone_else", "manager"),
      ),
    );
  });

  it("refuses a member editing the team", async () => {
    await assertFails(
      updateDoc(doc(as("bob"), "stores", STORE_ID, "members", "carol"), {
        role: "manager",
      }),
    );
  });

  it("lets the owner promote a staff member", async () => {
    await assertSucceeds(
      updateDoc(doc(as("alice"), "stores", STORE_ID, "members", "carol"), {
        role: "manager",
        updatedAt: "2026-12-04T09:00:00.000Z",
      }),
    );
  });
});

describe("stock access", () => {
  it("lets staff read stock", async () => {
    await assertSucceeds(getDocs(collection(as("carol"), "stores", STORE_ID, "products")));
  });

  it("refuses an outsider reading stock", async () => {
    await assertFails(getDocs(collection(as("dave"), "stores", STORE_ID, "products")));
  });

  it("lets a manager add a line", async () => {
    await assertSucceeds(
      setDoc(
        doc(as("bob"), "stores", STORE_ID, "products", "p2"),
        productDoc("bob"),
      ),
    );
  });

  it("refuses staff adding a line", async () => {
    await assertFails(
      setDoc(
        doc(as("carol"), "stores", STORE_ID, "products", "p2"),
        productDoc("carol"),
      ),
    );
  });

  it("refuses a line attributed to someone else", async () => {
    await assertFails(
      setDoc(
        doc(as("bob"), "stores", STORE_ID, "products", "p2"),
        productDoc("alice"),
      ),
    );
  });

  it("refuses a line written at an older generation", async () => {
    await assertFails(
      setDoc(
        doc(as("bob"), "stores", STORE_ID, "products", "p2"),
        productDoc("bob", { schemaVersion: 3 }),
      ),
    );
  });

  it("refuses an unknown extra field (schema pollution)", async () => {
    await assertFails(
      setDoc(
        doc(as("bob"), "stores", STORE_ID, "products", "p2"),
        productDoc("bob", { discount: 90 }),
      ),
    );
  });

  it("refuses an over-long name", async () => {
    await assertFails(
      setDoc(
        doc(as("bob"), "stores", STORE_ID, "products", "p2"),
        productDoc("bob", { name: "x".repeat(121) }),
      ),
    );
  });

  it("refuses a negative or fractional quantity", async () => {
    await assertFails(
      setDoc(
        doc(as("bob"), "stores", STORE_ID, "products", "p2"),
        productDoc("bob", { qty: -1 }),
      ),
    );
    await assertFails(
      setDoc(
        doc(as("bob"), "stores", STORE_ID, "products", "p2"),
        productDoc("bob", { qty: 1.5 }),
      ),
    );
  });

  it("refuses a malformed expiry", async () => {
    await assertFails(
      setDoc(
        doc(as("bob"), "stores", STORE_ID, "products", "p2"),
        productDoc("bob", { expiry: "20/12/2026" }),
      ),
    );
  });

  it("lets a manager fix a line", async () => {
    await assertSucceeds(
      updateDoc(doc(as("bob"), "stores", STORE_ID, "products", "p1"), {
        qty: 1,
        updatedAt: "2026-12-04T09:00:00.000Z",
      }),
    );
  });

  it("refuses rewriting who added the line", async () => {
    await assertFails(
      updateDoc(doc(as("bob"), "stores", STORE_ID, "products", "p1"), {
        createdBy: "bob",
      }),
    );
  });

  it("refuses moving a line to another generation", async () => {
    await assertFails(
      updateDoc(doc(as("bob"), "stores", STORE_ID, "products", "p1"), {
        schemaVersion: 3,
      }),
    );
  });

  it("refuses staff deleting a line", async () => {
    await assertFails(
      deleteDoc(doc(as("carol"), "stores", STORE_ID, "products", "p1")),
    );
  });

  it("lets a manager delete a line", async () => {
    await assertSucceeds(
      deleteDoc(doc(as("bob"), "stores", STORE_ID, "products", "p1")),
    );
  });
});

describe("legacy generation-3 products", () => {
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        doc(context.firestore(), "products", "legacy1"),
        legacyProductDoc("alice"),
      );
    });
  });

  it("stays readable by its owner", async () => {
    await assertSucceeds(getDoc(doc(as("alice"), "products", "legacy1")));
  });

  it("is not readable by anyone else", async () => {
    await assertFails(getDoc(doc(as("bob"), "products", "legacy1")));
  });

  it("cannot be written by a client", async () => {
    await assertFails(
      updateDoc(doc(as("alice"), "products", "legacy1"), { qty: 99 }),
    );
  });
});

describe("server-only collections", () => {
  it("hides migrations from clients", async () => {
    await assertFails(getDoc(doc(as("alice"), "migrations", "m1")));
    await assertFails(setDoc(doc(as("alice"), "migrations", "m1"), { step: 1 }));
  });

  it("hides audit entries from clients", async () => {
    await assertFails(getDoc(doc(as("alice"), "audit", "a1")));
  });

  it("denies any unmatched collection", async () => {
    await assertFails(getDoc(doc(as("alice"), "secrets", "s1")));
    await assertFails(setDoc(doc(as("alice"), "secrets", "s1"), { value: 1 }));
  });
});

describe("the rules file under test", () => {
  it("is the multi-tenant rules, not a stale copy", () => {
    expect(RULES).toContain("function canWriteStock(storeId)");
    expect(RULES).toContain("match /stores/{storeId}");
  });
});
