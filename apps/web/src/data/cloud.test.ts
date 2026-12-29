import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Product, ProductInput } from "./types";

type Row = Record<string, unknown>;
type Failure = { message: string };

type FakeState = {
  rows: Row[];
  events: Row[];
  productInserts: Row[];
  productUpdates: Row[];
  insertError: Failure | null;
  updateError: Failure | null;
  eventError: Failure | null;
  insertGate: Promise<void> | null;
  updateGate: Promise<void> | null;
};

type QueryResult = { data: unknown; error: Failure | null };

const hoisted = vi.hoisted(() => ({ client: null as unknown }));

vi.mock("../lib/supabase", () => ({
  getSupabase: () => hoisted.client,
}));

import { createCloudRepository } from "./cloud";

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

class FakeQuery implements PromiseLike<QueryResult> {
  private filter: { column: string; value: unknown } | null = null;

  constructor(
    private readonly state: FakeState,
    private readonly table: string,
    private readonly op: "select" | "insert" | "update",
    private readonly payload: Row | null = null,
  ) {}

  select(_columns?: string): this {
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filter = { column, value };
    return this;
  }

  insert(payload: Row): FakeQuery {
    return new FakeQuery(this.state, this.table, "insert", payload);
  }

  update(payload: Row): FakeQuery {
    return new FakeQuery(this.state, this.table, "update", payload);
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }

  private async execute(): Promise<QueryResult> {
    if (this.op === "select") {
      if (this.table === "products") {
        return { data: this.state.rows.map((row) => ({ ...row })), error: null };
      }
      if (this.table === "product_events") {
        return { data: [...this.state.events], error: null };
      }
      return { data: [], error: null };
    }

    if (this.op === "insert") {
      const payload = this.payload ?? {};
      if (this.table === "products") {
        this.state.productInserts.push(payload);
        if (this.state.insertGate) await this.state.insertGate;
        if (this.state.insertError) {
          return { data: null, error: this.state.insertError };
        }
        const row = { status: "in-stock", ...payload };
        this.state.rows.push(row);
        return { data: [row], error: null };
      }
      if (this.table === "product_events") {
        if (this.state.eventError) {
          return { data: null, error: this.state.eventError };
        }
        this.state.events.push(payload);
        return { data: [payload], error: null };
      }
      return { data: null, error: null };
    }

    const payload = this.payload ?? {};
    if (this.table === "products") {
      this.state.productUpdates.push(payload);
      if (this.state.updateGate) await this.state.updateGate;
      if (this.state.updateError) {
        return { data: null, error: this.state.updateError };
      }
      const filter = this.filter;
      let touched = 0;
      this.state.rows = this.state.rows.map((row) => {
        if (!filter || row[filter.column] !== filter.value) return row;
        touched += 1;
        return { ...row, ...payload };
      });
      return {
        data: touched > 0 ? [{ id: filter?.value }] : [],
        error: null,
      };
    }
    return { data: null, error: null };
  }
}

class FakeClient {
  constructor(private readonly state: FakeState) {}

  from(table: string): FakeQuery {
    return new FakeQuery(this.state, table, "select");
  }
}

const KEY = "refiner.shop.v4";

const INPUT: ProductInput = {
  barcode: "6009990001111",
  name: "Test Rusks",
  size: "1 L",
  category: "Bakery",
  qty: 4,
  buy: 10,
  sell: 15,
  expiry: "2027-01-15",
  note: "",
};

function freshState(): FakeState {
  return {
    rows: [],
    events: [],
    productInserts: [],
    productUpdates: [],
    insertError: null,
    updateError: null,
    eventError: null,
    insertGate: null,
    updateGate: null,
  };
}

let state: FakeState;

function localProducts(storeId: string): Product[] {
  const raw = window.localStorage.getItem(KEY);
  if (!raw) return [];
  const db = JSON.parse(raw) as { products?: Record<string, Product[]> };
  return db.products?.[storeId] ?? [];
}

async function setup() {
  const onProblem = vi.fn();
  const repository = createCloudRepository(
    "uid_owner",
    "katlego@example.com",
    "Katlego",
    onProblem,
  );
  const store = await repository.createStore("uid_owner", "Sediba Express");
  return { repository, storeId: store.id, onProblem };
}

function inputOf(product: Product, qty: number): ProductInput {
  return {
    barcode: product.barcode,
    name: product.name,
    size: product.size,
    category: product.category,
    qty,
    buy: product.buy,
    sell: product.sell,
    expiry: product.expiry,
    note: product.note,
  };
}

beforeEach(() => {
  state = freshState();
  hoisted.client = new FakeClient(state);
  (globalThis as { window?: unknown }).window = {
    localStorage: new MemoryStorage(),
  };
});

describe("cloud product writes", () => {
  it("awaits the Supabase insert, then shows the new row in Stock with one add event", async () => {
    const { repository, storeId } = await setup();
    let release!: () => void;
    state.insertGate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const saving = repository.createProduct(storeId, "uid_owner", INPUT);
    await Promise.resolve();
    await Promise.resolve();

    expect(state.productInserts).toHaveLength(1);
    expect(localProducts(storeId)).toHaveLength(0);
    expect(state.events).toHaveLength(0);

    release();
    await saving;

    const rows = localProducts(storeId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: "Test Rusks",
      size: "1 L",
      category: "Bakery",
      qty: 4,
      sell: 15,
      expiry: "2027-01-15",
    });
    expect(rows[0]).not.toHaveProperty("photo");
    expect(state.events).toHaveLength(1);
    expect(state.events[0]).toMatchObject({
      product_name: "Test Rusks",
      action: "add",
      amount: 4,
    });
  });

  it("refuses a blank name and writes no row", async () => {
    const { repository, storeId } = await setup();

    await expect(
      repository.createProduct(storeId, "uid_owner", {
        ...INPUT,
        name: "   ",
      }),
    ).rejects.toThrow("Give the product a name.");

    expect(state.productInserts).toHaveLength(0);
    expect(localProducts(storeId)).toHaveLength(0);
    expect(state.events).toHaveLength(0);
  });

  it("throws on an add write failure and leaves no false row in Stock", async () => {
    const { repository, storeId } = await setup();
    state.insertError = { message: "network down" };

    await expect(
      repository.createProduct(storeId, "uid_owner", INPUT),
    ).rejects.toThrow("network down");

    expect(state.productInserts).toHaveLength(1);
    expect(localProducts(storeId)).toHaveLength(0);
    expect(state.events).toHaveLength(0);
  });

  it("awaits a quick quantity update and writes one count event", async () => {
    const { repository, storeId } = await setup();
    await repository.createProduct(storeId, "uid_owner", INPUT);
    const product = localProducts(storeId)[0];
    if (!product) throw new Error("The line was not written.");
    state.events.length = 0;
    state.productUpdates.length = 0;

    let release!: () => void;
    state.updateGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const saving = repository.updateProduct(
      storeId,
      product,
      inputOf(product, 6),
    );
    await Promise.resolve();
    await Promise.resolve();

    expect(state.productUpdates).toHaveLength(1);
    expect(localProducts(storeId)[0]?.qty).toBe(4);
    expect(state.events).toHaveLength(0);

    release();
    await saving;

    expect(state.productUpdates[0]).toMatchObject({ quantity: 6 });
    expect(localProducts(storeId)[0]?.qty).toBe(6);
    expect(state.events).toHaveLength(1);
    expect(state.events[0]).toMatchObject({
      product_id: product.id,
      product_name: "Test Rusks",
      action: "count",
      amount: 6,
    });
  });

  it("throws on a quick quantity write failure and leaves the old count and no event", async () => {
    const { repository, storeId } = await setup();
    await repository.createProduct(storeId, "uid_owner", INPUT);
    const product = localProducts(storeId)[0];
    if (!product) throw new Error("The line was not written.");
    state.events.length = 0;
    state.productUpdates.length = 0;
    state.updateError = { message: "network down" };

    await expect(
      repository.updateProduct(storeId, product, inputOf(product, 6)),
    ).rejects.toThrow("network down");

    expect(state.productUpdates).toHaveLength(1);
    expect(localProducts(storeId)[0]?.qty).toBe(4);
    expect(state.events).toHaveLength(0);
  });

  it("stores an optional photo on the new row", async () => {
    const { repository, storeId } = await setup();
    const photo = "data:image/png;base64,AAAA";

    await repository.createProduct(storeId, "uid_owner", {
      ...INPUT,
      photo,
    });

    const rows = localProducts(storeId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Test Rusks", photo });
    expect(state.productInserts).toHaveLength(1);
    expect(state.productInserts[0]).toMatchObject({ photo });
  });
});
