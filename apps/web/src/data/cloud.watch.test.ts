import { beforeEach, describe, expect, it, vi } from "vitest";

import { createErrorLanes } from "../lib/errorLanes";

type FakeResult = { data: unknown; error: unknown };

const hoisted = vi.hoisted(() => ({
  client: null as unknown,
  tables: [] as string[],
  rpcs: [] as string[],
  auth: { getSession: 0, refresh: 0 },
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

function fakeClient(resultFor: (table: string) => FakeResult) {
  return {
    auth: {
      getSession: async () => {
        hoisted.auth.getSession += 1;
        return {
          data: { session: { access_token: "token" } },
          error: null,
        };
      },
      refreshSession: async () => {
        hoisted.auth.refresh += 1;
        return {
          data: { session: { access_token: "token-2" } },
          error: null,
        };
      },
    },
    from(table: string) {
      hoisted.tables.push(table);
      const result = resultFor(table);
      const builder = {
        select: () => builder,
        eq: () => builder,
        maybeSingle: async () => result,
        then: (
          resolve: (value: FakeResult) => unknown,
          reject?: (reason: unknown) => unknown,
        ) => Promise.resolve(result).then(resolve, reject),
      };
      return builder;
    },
    rpc(name: string) {
      hoisted.rpcs.push(name);
      return Promise.resolve(resultFor("list_team_members"));
    },
  };
}

const DENIED = {
  code: "42501",
  message: "permission denied for table users",
  hint: "Grant the required privileges to the current role with: GRANT SELECT ON auth.users TO authenticated;",
};

beforeEach(() => {
  hoisted.tables = [];
  hoisted.rpcs = [];
  hoisted.auth = { getSession: 0, refresh: 0 };
  vi.spyOn(console, "warn").mockImplementation(() => {});
  (globalThis as { window?: unknown }).window = {
    localStorage: new MemoryStorage(),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  };
});

async function settle(): Promise<void> {
  await new Promise((resolve) => {
    globalThis.setTimeout(resolve, 10);
  });
}

describe("background watchers with a forced 403", () => {
  it("shows the quiet lane and never the global banner for team members", async () => {
    hoisted.client = fakeClient(() => ({ data: null, error: DENIED }));
    const banner = vi.fn();
    const quiet = vi.fn();
    const lanes = createErrorLanes({ banner, quiet });
    const repository = createCloudRepository(
      "uid_owner",
      "owner@example.com",
      "Owner",
      vi.fn(),
    );

    const stop = repository.watchMembers(
      "store-1",
      () => lanes.backgroundOk("members"),
      lanes.background("members"),
    );
    await settle();
    expect(quiet).toHaveBeenCalledWith("members", true);
    quiet.mockClear();

    // A local write from another collection must not clear the quiet failure.
    const other = createLocalRepository({ seed: false });
    await other.createStore("uid_other", "Other shop");
    await settle();
    stop();

    expect(banner).not.toHaveBeenCalled();
    expect(quiet).not.toHaveBeenCalledWith("members", false);
    expect(hoisted.auth.getSession).toBe(1);
    expect(hoisted.auth.refresh).toBe(0);
    expect(hoisted.rpcs).toEqual(["list_team_members"]);
  });

  it("shows the quiet lane and never the global banner for planogram", async () => {
    hoisted.client = fakeClient(() => ({ data: null, error: DENIED }));
    const banner = vi.fn();
    const quiet = vi.fn();
    const lanes = createErrorLanes({ banner, quiet });
    const repository = createCloudRepository(
      "uid_staff",
      "staff@example.com",
      "Staff",
      vi.fn(),
    );

    const stop = repository.watchPlanogram(
      "store-1",
      () => {},
      lanes.background("planogram"),
    );
    await settle();
    stop();

    expect(banner).not.toHaveBeenCalled();
    expect(quiet).toHaveBeenCalledWith("planogram", true);
    expect(hoisted.auth.refresh).toBe(0);
    expect(hoisted.tables.filter((table) => table === "planogram")).toHaveLength(1);
  });
});
