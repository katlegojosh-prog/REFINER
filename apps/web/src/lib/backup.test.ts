import { describe, expect, it } from "vitest";

import { applyBackup, backupText, readBackup } from "./backup";

class MemoryStorage {
  private data = new Map<string, string>();

  get length(): number {
    return this.data.size;
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

const now = new Date("2026-12-13T10:00:00.000Z");

describe("backup file", () => {
  it("puts the whole shop back, and leaves the demo switch out", () => {
    const from = new MemoryStorage();
    from.setItem("refiner.shop.v4", '{"stores":[{"id":"store_1"}]}');
    from.setItem("merchant.settings.account.local_demo.v1", '{"appearance":{}}');
    from.setItem("merchant.counts.local_demo.store_1", '[{"before":3}]');
    from.setItem("merchant.person.name.v1", "Katlego");
    from.setItem("merchant.demo.skipSeed", "1");
    from.setItem("other-app.key", "keep out");

    const backup = readBackup(backupText(now, "Sediba Express", from));

    const to = new MemoryStorage();
    expect(applyBackup(backup, to)).toBe(4);
    expect(to.getItem("refiner.shop.v4")).toBe('{"stores":[{"id":"store_1"}]}');
    expect(to.getItem("merchant.counts.local_demo.store_1")).toBe('[{"before":3}]');
    expect(to.getItem("merchant.person.name.v1")).toBe("Katlego");
    expect(to.getItem("merchant.demo.skipSeed")).toBeNull();
    expect(to.getItem("other-app.key")).toBeNull();
  });

  it("refuses a file that is not a backup, in one plain line", () => {
    expect(() => readBackup("not a file")).toThrow(/not a backup file from The Merchant/);
    expect(() => readBackup('{"format":"something-else","version":1,"data":{}}')).toThrow(
      /not a backup file from The Merchant/,
    );
  });

  it("refuses a backup with no shop data", () => {
    expect(() =>
      readBackup('{"format":"the-merchant-backup","version":1,"data":{"other-app.key":"x"}}'),
    ).toThrow(/no shop data/);
  });
});
