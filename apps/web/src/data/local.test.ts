import { beforeEach, describe, expect, it } from "vitest";

import { OWNER_LOCKED_MESSAGE } from "../lib/team";
import type { Member, ShopRepository } from "./types";
import { createLocalRepository } from "./local";
import type { Product } from "./types";

/** The smallest localStorage the adapter uses, so no browser is needed. */
class MemoryStorage {
  private readonly map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  get length(): number {
    return this.map.size;
  }
}

function firstProducts(
  repository: ShopRepository,
  storeId: string,
): Promise<Product[]> {
  return new Promise((resolve, reject) => {
    let stop: (() => void) | undefined;
    let done = false;
    stop = repository.watchProducts(
      storeId,
      (list) => {
        if (done) return;
        done = true;
        resolve(list);
        queueMicrotask(() => stop?.());
      },
      reject,
    );
  });
}

beforeEach(() => {
  (globalThis as { window?: unknown }).window = {
    localStorage: new MemoryStorage(),
  };
});

describe("local repository", () => {
  it("writes a line through the contract and reads it back", async () => {
    const repository = createLocalRepository();
    const store = await repository.createStore("uid_owner", "Sediba Express");
    expect(store.name).toBe("Sediba Express");
    expect(store.currency).toBe("ZAR");

    await repository.createProduct(store.id, "uid_owner", {
      barcode: "6001240100011",
      name: "Clover Full Cream Milk",
      size: "1L",
      category: "Dairy",
      qty: 6,
      buy: 15.99,
      sell: 21.99,
      expiry: "2026-12-10",
      note: "Chilled aisle",
    });

    const products = await firstProducts(repository, store.id);
    expect(products).toHaveLength(1);
    expect(products[0]).toMatchObject({
      name: "Clover Full Cream Milk",
      qty: 6,
      schemaVersion: 6,
      createdBy: "uid_owner",
    });
    expect(products[0]?.id).toBeTruthy();
  });

  it("refuses to remove or demote the store owner", async () => {
    const repository = createLocalRepository({ seed: false });
    const store = await repository.createStore("uid_owner", "Sediba Express");
    const owner = {
      id: "uid_owner",
      uid: "uid_owner",
      role: "staff",
      schemaVersion: 4,
      addedBy: "",
      createdAt: "",
      updatedAt: "",
    } as unknown as Member;

    await expect(repository.setMemberRole(store.id, owner, "staff")).rejects.toThrow(
      OWNER_LOCKED_MESSAGE,
    );
    await expect(repository.removeMember(store.id, owner)).rejects.toThrow(
      OWNER_LOCKED_MESSAGE,
    );
  });
});
