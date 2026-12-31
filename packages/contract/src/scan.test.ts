import { describe, expect, it } from "vitest";

import { createBarcodeScanLoop, shouldAcceptScan } from "./domain/scan.js";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("shouldAcceptScan", () => {
  it("accepts a plausible code the first time", () => {
    expect(shouldAcceptScan("6001240100011", null, 1_000)).toBe(true);
  });

  it("rejects camera noise", () => {
    expect(shouldAcceptScan("", null, 1_000)).toBe(false);
    expect(shouldAcceptScan("a", null, 1_000)).toBe(false);
  });

  it("rejects the same code inside the cooldown", () => {
    const last = { code: "6001240100011", at: 1_000 };
    expect(shouldAcceptScan("6001240100011", last, 1_500)).toBe(false);
    expect(shouldAcceptScan("6001240100011", last, 3_000)).toBe(true);
  });

  it("accepts a different code immediately", () => {
    const last = { code: "6001240100011", at: 1_000 };
    expect(shouldAcceptScan("6001240100028", last, 1_100)).toBe(true);
  });
});

describe("createBarcodeScanLoop", () => {
  it("emits the first plausible code, then stops itself", async () => {
    const emitted: string[] = [];
    const loop = createBarcodeScanLoop({
      decode: async () => ["6001240100011"],
      onCode: (code) => emitted.push(code),
      intervalMs: 5,
    });

    loop.start();
    await wait(60);

    expect(emitted).toEqual(["6001240100011"]);
    expect(loop.isRunning()).toBe(false);
  });

  it("skips noise and takes the first real code in the same frame", async () => {
    const emitted: string[] = [];
    const loop = createBarcodeScanLoop({
      decode: async () => ["", "?", "6001240100011"],
      onCode: (code) => emitted.push(code),
      intervalMs: 5,
    });

    loop.start();
    await wait(60);
    loop.stop();

    expect(emitted).toEqual(["6001240100011"]);
  });

  it("emits nothing while every frame is empty", async () => {
    const emitted: string[] = [];
    const loop = createBarcodeScanLoop({
      decode: async () => [],
      onCode: (code) => emitted.push(code),
      intervalMs: 5,
    });

    loop.start();
    await wait(40);
    loop.stop();

    expect(emitted).toEqual([]);
    expect(loop.isRunning()).toBe(false);
  });

  it("does not emit after stop", async () => {
    const emitted: string[] = [];
    const loop = createBarcodeScanLoop({
      decode: async () => ["6001240100011"],
      onCode: (code) => emitted.push(code),
      intervalMs: 10,
      schedule: () => () => {},
    });

    loop.start();
    loop.stop();
    await wait(40);

    expect(emitted).toEqual([]);
  });

  it("survives a decoder error and keeps scanning", async () => {
    const errors: unknown[] = [];
    let calls = 0;

    const loop = createBarcodeScanLoop({
      decode: async () => {
        calls += 1;
        throw new Error("no frame");
      },
      onCode: () => {},
      onError: (error) => errors.push(error),
      intervalMs: 5,
    });

    loop.start();
    await wait(50);
    loop.stop();

    expect(calls).toBeGreaterThan(1);
    expect(errors.length).toBeGreaterThan(0);
  });

  it("does not stack timers when started twice", async () => {
    let calls = 0;
    const loop = createBarcodeScanLoop({
      decode: async () => {
        calls += 1;
        return [];
      },
      onCode: () => {},
      intervalMs: 10,
    });

    loop.start();
    loop.start();
    await wait(45);
    loop.stop();

    expect(calls).toBeLessThanOrEqual(6);
  });

  it("does not fire a slow frame after being stopped", async () => {
    const emitted: string[] = [];
    const loop = createBarcodeScanLoop({
      decode: async () => {
        await wait(30);
        return ["6001240100011"];
      },
      onCode: (code) => emitted.push(code),
      intervalMs: 5,
    });

    loop.start();
    await wait(10);
    loop.stop();
    await wait(60);

    expect(emitted).toEqual([]);
  });
  it("accepts a plausible code on the first tick at the 250 ms cadence", async () => {
    const emitted: string[] = [];
    const loop = createBarcodeScanLoop({
      decode: async () => ["6001240100011"],
      onCode: (code) => emitted.push(code),
    });

    loop.start();
    await wait(300);

    expect(emitted).toEqual(["6001240100011"]);
    expect(loop.isRunning()).toBe(false);
  });

  it("skips an implausible code on one tick and still accepts the next plausible one", async () => {
    const emitted: string[] = [];
    let calls = 0;

    const loop = createBarcodeScanLoop({
      decode: async () => {
        calls += 1;
        return calls === 1 ? ["12"] : ["6001240100011"];
      },
      onCode: (code) => emitted.push(code),
      intervalMs: 5,
    });

    loop.start();
    await wait(60);
    loop.stop();

    expect(emitted).toEqual(["6001240100011"]);
  });
});
