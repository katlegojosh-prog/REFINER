import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OFFLINE_FLUSH_KEY, flushOfflineCopy, registerOfflineFlush } from "./offlineFlush";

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
}

describe("offline flush save path", () => {
  let storage: MemoryStorage;
  let listeners: Record<string, ((...args: any[]) => void)[]>;

  beforeEach(() => {
    storage = new MemoryStorage();
    listeners = { pagehide: [], visibilitychange: [] };

    (globalThis as any).window = {
      localStorage: storage,
      addEventListener: (type: string, cb: any) => {
        (listeners[type] ??= []).push(cb);
      },
      removeEventListener: (type: string, cb: any) => {
        listeners[type] = (listeners[type] ?? []).filter((l) => l !== cb);
      },
    };
    (globalThis as any).document = {
      visibilityState: "visible",
      addEventListener: (type: string, cb: any) => {
        (listeners[type] ??= []).push(cb);
      },
      removeEventListener: (type: string, cb: any) => {
        listeners[type] = (listeners[type] ?? []).filter((l) => l !== cb);
      },
    };
  });

  afterEach(() => {
    delete (globalThis as any).window;
    delete (globalThis as any).document;
  });

  it("writes the close marker on flush", () => {
    flushOfflineCopy();
    expect(storage.getItem(OFFLINE_FLUSH_KEY)).toBeTruthy();
  });

  it("flushes on pagehide", () => {
    registerOfflineFlush();
    expect(storage.getItem(OFFLINE_FLUSH_KEY)).toBeNull();

    for (const cb of listeners.pagehide ?? []) cb();
    expect(storage.getItem(OFFLINE_FLUSH_KEY)).toBeTruthy();
  });

  it("flushes on visibilitychange when hidden", () => {
    registerOfflineFlush();
    expect(storage.getItem(OFFLINE_FLUSH_KEY)).toBeNull();

    // visible: no flush
    (globalThis as any).document.visibilityState = "visible";
    for (const cb of listeners.visibilitychange ?? []) cb();
    expect(storage.getItem(OFFLINE_FLUSH_KEY)).toBeNull();

    // hidden: flush
    (globalThis as any).document.visibilityState = "hidden";
    for (const cb of listeners.visibilitychange ?? []) cb();
    expect(storage.getItem(OFFLINE_FLUSH_KEY)).toBeTruthy();
  });

  it("cleanup removes the listeners", () => {
    const cleanup = registerOfflineFlush();
    expect(listeners.pagehide ?? []).toHaveLength(1);
    expect(listeners.visibilitychange ?? []).toHaveLength(1);

    cleanup();
    expect(listeners.pagehide ?? []).toHaveLength(0);
    expect(listeners.visibilitychange ?? []).toHaveLength(0);
  });
});