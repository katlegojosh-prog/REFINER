import { describe, expect, it } from "vitest";

import {
  MEMBER_SCHEMA_VERSION,
  PRODUCT_SCHEMA_VERSION,
  STORE_SCHEMA_VERSION,
} from "./current.js";
import { memberV4Schema } from "./schema/member-v4.js";
import { productV4Schema } from "./schema/product-v4.js";
import { storeV4Schema } from "./schema/store-v4.js";
import {
  ContractError,
  upcastMember,
  upcastStore,
} from "./upcast.js";
import {
  changeMemberRole,
  createMemberDocument,
  createStoreDocument,
  createStoreProduct,
  updateStoreDocument,
  updateStoreProduct,
} from "./domain/tenant.js";
import { EMPTY_PRODUCT_INPUT } from "./domain/productDoc.js";

const NOW = "2026-12-03T09:00:00.000Z";

describe("createStoreDocument", () => {
  it("makes the creator the owner at the current generation", () => {
    const store = createStoreDocument({ name: "Sediba Express" }, {
      ownerId: "uid_owner",
      now: NOW,
    });

    expect(store.ownerId).toBe("uid_owner");
    expect(store.schemaVersion).toBe(STORE_SCHEMA_VERSION);
    expect(store.currency).toBe("ZAR");
    expect(store.createdAt).toBe(NOW);
    expect(store.updatedAt).toBe(NOW);
    expect(storeV4Schema.safeParse(store).success).toBe(true);
  });

  it("falls back to a usable name instead of an invalid document", () => {
    const store = createStoreDocument({ name: "   " }, {
      ownerId: "uid_owner",
      now: NOW,
    });
    expect(store.name).toBe("My store");
    expect(storeV4Schema.safeParse(store).success).toBe(true);
  });

  it("rejects a currency that would fail the rules", () => {
    const store = createStoreDocument({ name: "Shop", currency: "r1" }, {
      ownerId: "uid_owner",
      now: NOW,
    });
    expect(store.currency).toBe("ZAR");
  });
});

describe("updateStoreDocument", () => {
  const store = createStoreDocument({ name: "Sediba Express" }, {
    ownerId: "uid_owner",
    now: NOW,
  });

  it("renames without touching ownership or creation time", () => {
    const updated = updateStoreDocument(store, { name: "Sediba Express 2" }, {
      now: "2026-12-04T09:00:00.000Z",
    });
    expect(updated.name).toBe("Sediba Express 2");
    expect(updated.ownerId).toBe(store.ownerId);
    expect(updated.createdAt).toBe(store.createdAt);
    expect(storeV4Schema.safeParse(updated).success).toBe(true);
  });
});

describe("createMemberDocument", () => {
  it("grants manager or staff only", () => {
    for (const role of ["manager", "staff"] as const) {
      const member = createMemberDocument({ uid: "uid_x", role }, {
        addedBy: "uid_owner",
        now: NOW,
      });
      expect(member.role).toBe(role);
      expect(member.schemaVersion).toBe(MEMBER_SCHEMA_VERSION);
      expect(memberV4Schema.safeParse(member).success).toBe(true);
    }
  });

  it("has no way to express ownership", () => {
    // The type system refuses it; this documents the intent at runtime.
    expect(memberV4Schema.safeParse({
      schemaVersion: 4,
      uid: "uid_x",
      role: "owner",
      addedBy: "uid_owner",
      createdAt: NOW,
      updatedAt: NOW,
    }).success).toBe(false);
  });

  it("changes a role without changing the uid", () => {
    const member = createMemberDocument({ uid: "uid_x", role: "staff" }, {
      addedBy: "uid_owner",
      now: NOW,
    });
    const promoted = changeMemberRole(member, "manager", {
      now: "2026-12-04T09:00:00.000Z",
    });
    expect(promoted.role).toBe("manager");
    expect(promoted.uid).toBe(member.uid);
    expect(promoted.addedBy).toBe("uid_owner");
  });
});

describe("store products", () => {
  const input = {
    ...EMPTY_PRODUCT_INPUT,
    name: "White Bread",
    expiry: "2026-12-08",
    qty: 3,
    buy: 12.5,
    sell: 17.99,
  };

  it("records authorship, not ownership", () => {
    const product = createStoreProduct(input, { createdBy: "uid_staff", now: NOW });
    expect(product.createdBy).toBe("uid_staff");
    expect(product.schemaVersion).toBe(PRODUCT_SCHEMA_VERSION);
    expect(product["ownerId"]).toBeUndefined();
    expect(productV4Schema.safeParse(product).success).toBe(true);
  });

  it("keeps the author and generation but moves updatedAt on edit", () => {
    const product = createStoreProduct(input, { createdBy: "uid_staff", now: NOW });
    const updated = updateStoreProduct(product, { ...input, qty: 1 }, {
      now: "2026-12-04T09:00:00.000Z",
    });

    expect(updated.qty).toBe(1);
    expect(updated.createdBy).toBe("uid_staff");
    expect(updated.createdAt).toBe(NOW);
    expect(updated.updatedAt).toBe("2026-12-04T09:00:00.000Z");
    expect(updated.schemaVersion).toBe(PRODUCT_SCHEMA_VERSION);
  });
});

describe("read funnels", () => {
  const store = createStoreDocument({ name: "Sediba Express" }, {
    ownerId: "uid_owner",
    now: NOW,
  });
  const member = createMemberDocument({ uid: "uid_x", role: "staff" }, {
    addedBy: "uid_owner",
    now: NOW,
  });

  it("validates a current store", () => {
    expect(upcastStore(store).ownerId).toBe("uid_owner");
  });

  it("refuses a store from another generation", () => {
    expect(() => upcastStore({ ...store, schemaVersion: 3 })).toThrow(ContractError);
  });

  it("refuses a store with no generation", () => {
    const { schemaVersion: _dropped, ...unversioned } = store;
    expect(() => upcastStore(unversioned)).toThrow(ContractError);
  });

  it("validates a current member", () => {
    expect(upcastMember(member).role).toBe("staff");
  });

  it("refuses a member document claiming ownership", () => {
    expect(() => upcastMember({ ...member, role: "owner" })).toThrow();
  });

  it("refuses a member from another generation", () => {
    expect(() => upcastMember({ ...member, schemaVersion: 3 })).toThrow(ContractError);
  });
});
