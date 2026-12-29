import { beforeEach, describe, expect, it } from "vitest";

import type { Product, ProductInput, ShopRepository } from "../data/types";
import { createLocalRepository } from "../data/local";
import { countFromText, stepCount } from "./count";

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

function inputOf(product: Product): ProductInput {
  return {
    barcode: product.barcode,
    name: product.name,
    size: product.size,
    category: product.category,
    qty: product.qty,
    buy: product.buy,
    sell: product.sell,
    expiry: product.expiry,
    note: product.note,
  };
}

beforeEach(() => {
  (globalThis as { window?: unknown }).window = {
    localStorage: new MemoryStorage(),
  };
});

describe("quick count", () => {
  it("saves the count, and minus at 0 stays at 0", async () => {
    const repository = createLocalRepository();
    const store = await repository.createStore("uid_owner", "Sediba Express");
    await repository.createProduct(store.id, "uid_owner", {
      barcode: "6001240100011",
      name: "Clover Full Cream Milk",
      size: "1L",
      category: "Dairy",
      qty: 6,
      buy: 15.99,
      sell: 21.99,
      expiry: "2026-12-20",
      note: "",
    });

    const before = (await firstProducts(repository, store.id))[0];
    if (!before) throw new Error("The line was not written.");
    expect(before.qty).toBe(6);

    // Two taps on plus, then Save: the same write the panel makes.
    const next = stepCount(before.qty, 2);
    expect(next).toBe(8);
    await repository.updateProduct(store.id, before, {
      ...inputOf(before),
      qty: next,
    });

    const saved = (await firstProducts(repository, store.id))[0];
    expect(saved?.qty).toBe(8);

    // The two hard stops.
    expect(stepCount(0, -1)).toBe(0);
    expect(stepCount(999, 1)).toBe(999);
    expect(countFromText("-3")).toBe(0);
    expect(countFromText("1000")).toBe(999);
  });
});
