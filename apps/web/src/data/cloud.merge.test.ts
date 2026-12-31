import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ProductInput } from "./types";

const hoisted = vi.hoisted(() => ({
  client: null as unknown,
  rows: [] as any[],
}));

vi.mock("../lib/supabase", () => ({
  getSupabase: () => hoisted.client,
}));

import { createCloudRepository } from "./cloud";
import { createLocalRepository } from "./local";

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
}

function fakeClient() {
  return {
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "token" } },
        error: null,
      }),
      refreshSession: async () => ({
        data: { session: { access_token: "token-2" } },
        error: null,
      }),
    },
    from(table: string) {
      const result =
        table === "products"
          ? { data: hoisted.rows.map((row: any) => ({ ...row })), error: null }
          : { data: [], error: null };
      const builder: any = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => result,
        then: (resolve: any, reject?: any) =>
          Promise.resolve(result).then(resolve, reject),
      };
      return builder;
    },
  };
}

const INPUT: ProductInput = {
  barcode: "6009990001111",
  name: "Phone Only Rusks",
  size: "1 L",
  category: "Bakery",
  qty: 4,
  buy: 10,
  sell: 15,
  expiry: "2027-01-15",
  note: "",
};

beforeEach(() => {
  hoisted.rows = [];
  hoisted.client = fakeClient();
  (globalThis as any).window = {
    localStorage: new MemoryStorage(),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
  };
});

function readLocalProducts(storeId: string): any[] {
  const raw = window.localStorage.getItem("refiner.shop.v4");
  if (!raw) return [];
  const db = JSON.parse(raw) as { products?: Record<string, any[]> };
  return db.products?.[storeId] ?? [];
}

async function settle(): Promise<void> {
  await new Promise((resolve) => {
    globalThis.setTimeout(resolve, 20);
  });
}

describe("merge keeps phone-only product", () => {
  it("keeps a product that exists only on the phone after a cloud sync", async () => {
    const local = createLocalRepository({ seed: false });
    const store = await local.createStore("uid_owner", "Sediba Express");
    await local.createProduct(store.id, "uid_owner", INPUT);

    hoisted.rows = [];

    const onProblem = vi.fn();
    const repository = createCloudRepository(
      "uid_owner",
      "katlego@example.com",
      "Katlego",
      onProblem,
    );

    const stop = repository.watchProducts(store.id, () => {}, vi.fn());

    await settle();
    await settle();

    const localProducts = readLocalProducts(store.id);
    expect(localProducts).toHaveLength(1);
    expect(localProducts[0]?.name).toBe("Phone Only Rusks");

    stop();
  });

  it("restores a cloud row and keeps the phone-only line alongside it", async () => {
    const local = createLocalRepository({ seed: false });
    const store = await local.createStore("uid_owner", "Sediba Express");
    await local.createProduct(store.id, "uid_owner", INPUT);

    hoisted.rows = [
      {
        id: "cloud-row-1",
        name: "Cloud Milk",
        barcode: "6001240100011",
        quantity: 2,
        expiry_date: "2026-12-20",
        status: "in-stock",
        size: "1L",
        price: 21.99,
        category: "Dairy",
        created_by: "uid_owner",
        updated_by: null,
      },
    ];

    const onProblem = vi.fn();
    const repository = createCloudRepository(
      "uid_owner",
      "katlego@example.com",
      "Katlego",
      onProblem,
    );

    const stop = repository.watchProducts(store.id, () => {}, vi.fn());
    await settle();
    await settle();

    const localProducts = readLocalProducts(store.id);
    expect(localProducts).toHaveLength(2);
    expect(localProducts.map((p: any) => p.name).sort()).toEqual([
      "Cloud Milk",
      "Phone Only Rusks",
    ]);

    stop();
  });
});