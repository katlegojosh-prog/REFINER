import { beforeEach, describe, expect, it, vi } from "vitest";

import { roleFor } from "@refiner/contract";

import { OWNER_LOCKED_MESSAGE } from "../lib/team";
import type { Member, Store } from "./types";

type Row = Record<string, unknown>;
type QueryResult = { data: unknown; error: { message: string } | null };

type FakeTables = {
  profiles?: Row[];
  stores?: Row[];
  store_members?: Row[];
  errors?: Record<string, { message: string } | null>;
};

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
}

class FakeQuery {
  private readonly filters: Array<{ column: string; value: unknown }> = [];
  private max: number | null = null;

  constructor(
    private readonly tables: FakeTables,
    private readonly table: string,
  ) {}

  select(_columns?: string): this {
    return this;
  }

  eq(column: string, value: unknown): this {
    this.filters.push({ column, value });
    return this;
  }

  limit(count: number): this {
    this.max = count;
    return this;
  }

  maybeSingle(): Promise<QueryResult> {
    const result = this.execute();
    if (result.error) return Promise.resolve(result);
    const rows = result.data as Row[];
    return Promise.resolve({ data: rows.length > 0 ? rows[0] : null, error: null });
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private execute(): QueryResult {
    const error = this.tables.errors?.[this.table];
    if (error) return { data: null, error };
    const source = (this.tables as Record<string, Row[] | undefined>)[this.table] ?? [];
    let rows = source.filter((row) =>
      this.filters.every((filter) => row[filter.column] === filter.value),
    );
    if (this.max !== null) rows = rows.slice(0, this.max);
    return { data: rows.map((row) => ({ ...row })), error: null };
  }
}

function displayName(row: Row | undefined): string {
  if (!row) return "";
  for (const value of [row.full_name, row.name, row.email]) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return typeof row.id === "string" ? row.id.slice(0, 8) : "";
}

function fakeClient(tables: FakeTables) {
  return {
    auth: {
      getSession: async () => ({
        data: { session: { access_token: "token" } },
        error: null,
      }),
      refreshSession: async () => ({
        data: { session: { access_token: "token" } },
        error: null,
      }),
    },
    from(table: string) {
      return new FakeQuery(tables, table);
    },
    rpc(name: string, args?: Record<string, unknown>) {
      if (name !== "list_team_members") {
        return Promise.resolve({ data: null, error: { message: `unknown rpc ${name}` } });
      }
      const error = tables.errors?.list_team_members;
      if (error) return Promise.resolve({ data: null, error });
      const storeId = args?.p_store_id;
      const profiles = (tables.profiles ?? []).filter((p) => p.store_id === storeId);
      const rows: Row[] = [];
      for (const profile of profiles) {
        if (String(profile.role ?? "").toLowerCase() !== "owner") continue;
        rows.push({
          user_id: profile.id,
          role: "owner",
          name: displayName(profile),
          email: typeof profile.email === "string" ? profile.email : "",
        });
      }
      for (const membership of tables.store_members ?? []) {
        if (membership.store_id !== storeId) continue;
        if (rows.some((row) => row.user_id === membership.user_id)) continue;
        const profile = profiles.find((p) => p.id === membership.user_id);
        rows.push({
          user_id: membership.user_id,
          role: String(membership.role ?? "").toLowerCase(),
          name: displayName(profile),
          email:
            profile && typeof profile.email === "string" ? profile.email : "",
        });
      }
      return Promise.resolve({ data: rows, error: null });
    },
  };
}

function readStore(repository: ReturnType<typeof createCloudRepository>, storeId: string) {
  return new Promise<Store>((resolve, reject) => {
    let settled = false;
    let stop = () => {};
    stop = repository.watchStore(
      storeId,
      (store) => {
        if (!store || settled) return;
        settled = true;
        stop();
        resolve(store);
      },
      reject,
    );
  });
}

function readMembers(
  repository: ReturnType<typeof createCloudRepository>,
  storeId: string,
) {
  return new Promise<Member[]>((resolve, reject) => {
    let latest: Member[] = [];
    let stop = () => {};
    const timer = globalThis.setTimeout(() => {
      stop();
      resolve(latest);
    }, 30);
    stop = repository.watchMembers(
      storeId,
      (members) => {
        latest = members;
      },
      (error) => {
        globalThis.clearTimeout(timer);
        stop();
        reject(error);
      },
    );
  });
}

const STORE_ID = "7b00ab90-c9c8-486b-9e31-11d0c42d7610";
const OWNER_UID = "uid_owner";
const MANAGER_UID = "uid_manager";
const STAFF_UID = "uid_staff";

function tables(overrides: FakeTables = {}): FakeTables {
  return {
    profiles: [
      {
        id: OWNER_UID,
        store_id: STORE_ID,
        role: "Owner",
        full_name: "Katlego Mothiba",
        name: "Katlego Mothiba",
        email: "katlegojosh@gmail.com",
      },
      {
        id: MANAGER_UID,
        store_id: STORE_ID,
        role: "Manager",
        full_name: "Sipho Dlamini",
        name: "Sipho Dlamini",
        email: "manager@sediba.example",
      },
      {
        id: STAFF_UID,
        store_id: STORE_ID,
        role: "Staff",
        full_name: "Lerato Nkosi",
        name: "Lerato Nkosi",
        email: "staff@sediba.example",
      },
    ],
    stores: [{ id: STORE_ID, name: "Default store" }],
    store_members: [
      {
        store_id: STORE_ID,
        user_id: MANAGER_UID,
        role: "manager",
        created_at: "2026-12-17T00:00:00.000Z",
      },
      {
        store_id: STORE_ID,
        user_id: STAFF_UID,
        role: "staff",
        created_at: "2026-12-17T00:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  (globalThis as { window?: unknown }).window = {
    localStorage: new MemoryStorage(),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
});

describe("cloud store reads by profile", () => {
  it("manager: returns the real store id, manager role, and the owner as ownerId", async () => {
    hoisted.client = fakeClient(tables());
    const repository = createCloudRepository(
      MANAGER_UID,
      "manager@example.com",
      "Manager",
      vi.fn(),
    );

    const stores = await repository.listStores(MANAGER_UID);
    expect(stores).toHaveLength(1);
    expect(stores[0]?.id).toBe(STORE_ID);
    expect(stores[0]?.name).toBe("Default store");

    const store = await readStore(repository, STORE_ID);
    const members = await readMembers(repository, STORE_ID);

    expect(store.ownerId).toBe(OWNER_UID);
    expect(store.ownerId).not.toBe(MANAGER_UID);
    expect(roleFor(store, MANAGER_UID, members)).toBe("manager");
    expect(members.filter((member) => member.role === "manager")).toHaveLength(1);
  });

  it("owner: role stays owner", async () => {
    hoisted.client = fakeClient(tables());
    const repository = createCloudRepository(
      OWNER_UID,
      "owner@example.com",
      "Owner",
      vi.fn(),
    );

    const stores = await repository.listStores(OWNER_UID);
    expect(stores).toHaveLength(1);
    expect(stores[0]?.id).toBe(STORE_ID);

    const store = await readStore(repository, STORE_ID);
    const members = await readMembers(repository, STORE_ID);

    expect(store.ownerId).toBe(OWNER_UID);
    expect(roleFor(store, OWNER_UID, members)).toBe("owner");
  });

  it("staff: role is staff and ownerId is never the staff uid", async () => {
    hoisted.client = fakeClient(tables());
    const repository = createCloudRepository(
      STAFF_UID,
      "staff@example.com",
      "Staff",
      vi.fn(),
    );

    const stores = await repository.listStores(STAFF_UID);
    expect(stores).toHaveLength(1);
    expect(stores[0]?.id).toBe(STORE_ID);

    const store = await readStore(repository, STORE_ID);
    const members = await readMembers(repository, STORE_ID);

    expect(store.ownerId).not.toBe(STAFF_UID);
    expect(store.ownerId).toBe(OWNER_UID);
    expect(roleFor(store, STAFF_UID, members)).toBe("staff");
  });

  it("new signed-in user with no profile store_id keeps the local fallback", async () => {
    hoisted.client = fakeClient(
      tables({
        profiles: [{ id: "uid_new", store_id: null, role: null }],
        store_members: [],
      }),
    );
    const repository = createCloudRepository(
      "uid_new",
      "new@example.com",
      "New",
      vi.fn(),
    );

    const stores = await repository.listStores("uid_new");
    expect(stores).toHaveLength(1);
    expect(stores[0]?.name).toBe("My shop");
    expect(stores[0]?.ownerId).toBe("uid_new");
  });

  it("profile read error creates no new store", async () => {
    hoisted.client = fakeClient(
      tables({ errors: { profiles: { message: "network down" } } }),
    );
    const repository = createCloudRepository(
      MANAGER_UID,
      "manager@example.com",
      "Manager",
      vi.fn(),
    );

    const stores = await repository.listStores(MANAGER_UID);
    expect(stores).toEqual([]);
    expect(window.localStorage.getItem("refiner.shop.v4")).toBeNull();
  });

  it("missing store row uses the real id and the fallback name", async () => {
    hoisted.client = fakeClient(tables({ stores: [] }));
    const repository = createCloudRepository(
      MANAGER_UID,
      "manager@example.com",
      "Manager",
      vi.fn(),
    );

    const stores = await repository.listStores(MANAGER_UID);
    expect(stores).toHaveLength(1);
    expect(stores[0]?.id).toBe(STORE_ID);
    expect(stores[0]?.name).toBe("Your shop");

    const store = await readStore(repository, STORE_ID);
    expect(store.id).toBe(STORE_ID);
    expect(store.name).toBe("Your shop");
    expect(store.ownerId).toBe(OWNER_UID);
  });

  it("missing owner row leaves ownerId empty so role comes from membership", async () => {
    hoisted.client = fakeClient(
      tables({
        profiles: [
          {
            id: MANAGER_UID,
            store_id: STORE_ID,
            role: "Manager",
            full_name: "Sipho Dlamini",
          },
        ],
      }),
    );
    const repository = createCloudRepository(
      MANAGER_UID,
      "manager@example.com",
      "Manager",
      vi.fn(),
    );

    const store = await readStore(repository, STORE_ID);
    const members = await readMembers(repository, STORE_ID);

    expect(store.ownerId).toBe("");
    expect(store.ownerId).not.toBe(MANAGER_UID);
    expect(roleFor(store, MANAGER_UID, members)).toBe("manager");
  });

  it("owner with no store_members row still gets in as owner", async () => {
    hoisted.client = fakeClient(
      tables({
        store_members: [],
      }),
    );
    const repository = createCloudRepository(
      OWNER_UID,
      "katlegojosh@gmail.com",
      "Katlego Mothiba",
      vi.fn(),
    );

    const stores = await repository.listStores(OWNER_UID);
    expect(stores).toHaveLength(1);
    expect(stores[0]?.id).toBe(STORE_ID);

    const store = await readStore(repository, STORE_ID);
    const members = await readMembers(repository, STORE_ID);

    expect(store.ownerId).toBe(OWNER_UID);
    expect(store.ownerName).toBe("Katlego Mothiba");
    expect(members).toEqual([]);
    expect(roleFor(store, OWNER_UID, members)).toBe("owner");
  });

  it("members show names, never ids, with full_name then name then email then short id", async () => {
    hoisted.client = fakeClient(
      tables({
        profiles: [
          {
            id: OWNER_UID,
            store_id: STORE_ID,
            role: "Owner",
            full_name: "Katlego Mothiba",
            name: "Katlego",
            email: "katlegojosh@gmail.com",
          },
          {
            id: MANAGER_UID,
            store_id: STORE_ID,
            role: "Manager",
            full_name: "Sipho Dlamini",
            name: "Sipho",
            email: "manager@sediba.example",
          },
          {
            id: STAFF_UID,
            store_id: STORE_ID,
            role: "Staff",
            full_name: null,
            name: "Lerato Nkosi",
            email: "staff@sediba.example",
          },
          {
            id: "uid_email_only",
            store_id: STORE_ID,
            role: "Staff",
            full_name: null,
            name: null,
            email: "emailonly@sediba.example",
          },
          {
            id: "uid_nothing_known",
            store_id: STORE_ID,
            role: "Staff",
            full_name: null,
            name: null,
            email: null,
          },
        ],
        store_members: [
          {
            store_id: STORE_ID,
            user_id: OWNER_UID,
            role: "owner",
            created_at: "2026-12-30T00:00:00.000Z",
          },
          {
            store_id: STORE_ID,
            user_id: MANAGER_UID,
            role: "manager",
            created_at: "2026-12-17T00:00:00.000Z",
          },
          {
            store_id: STORE_ID,
            user_id: STAFF_UID,
            role: "staff",
            created_at: "2026-12-17T00:00:00.000Z",
          },
          {
            store_id: STORE_ID,
            user_id: "uid_email_only",
            role: "staff",
            created_at: "2026-12-17T00:00:00.000Z",
          },
          {
            store_id: STORE_ID,
            user_id: "uid_nothing_known",
            role: "staff",
            created_at: "2026-12-17T00:00:00.000Z",
          },
        ],
      }),
    );
    const repository = createCloudRepository(
      OWNER_UID,
      "katlegojosh@gmail.com",
      "Katlego Mothiba",
      vi.fn(),
    );

    const store = await readStore(repository, STORE_ID);
    const members = await readMembers(repository, STORE_ID);

    expect(store.ownerId).toBe(OWNER_UID);
    expect(store.ownerName).toBe("Katlego Mothiba");
    expect(members).toHaveLength(4);
    expect(members.map((member) => member.name)).toEqual(
      expect.arrayContaining([
        "Sipho Dlamini",
        "Lerato Nkosi",
        "emailonly@sediba.example",
        "uid_noth",
      ]),
    );
    expect(members.some((member) => member.uid === OWNER_UID)).toBe(false);
    expect(
      members.every((member) => (member.role as string) !== "owner"),
    ).toBe(true);
  });

  it("refuses to remove or demote the owner", async () => {
    hoisted.client = fakeClient(tables());
    const repository = createCloudRepository(
      OWNER_UID,
      "katlegojosh@gmail.com",
      "Katlego Mothiba",
      vi.fn(),
    );
    await readStore(repository, STORE_ID);
    const owner = {
      id: OWNER_UID,
      uid: OWNER_UID,
      role: "manager",
      schemaVersion: 4,
      addedBy: "",
      createdAt: "",
      updatedAt: "",
    } as unknown as Member;

    await expect(repository.setMemberRole(STORE_ID, owner, "staff")).rejects.toThrow(
      OWNER_LOCKED_MESSAGE,
    );
    await expect(repository.removeMember(STORE_ID, owner)).rejects.toThrow(
      OWNER_LOCKED_MESSAGE,
    );
  });
});
