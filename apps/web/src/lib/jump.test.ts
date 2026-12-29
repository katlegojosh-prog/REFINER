import { describe, expect, it } from "vitest";

import { buildJumpEntries, searchJump } from "./jump";
import { TAB_IDS } from "./tabs";

const ALL_VISIBLE = buildJumpEntries(TAB_IDS);
const STAFF_VISIBLE = buildJumpEntries([
  "today",
  "stock",
  "planogram",
  "report",
  "progress",
]);

describe("jump search", () => {
  it("returns all entries for an empty query, tabs first then Settings", () => {
    const results = searchJump(ALL_VISIBLE, "");
    expect(results).toEqual(ALL_VISIBLE);
    expect(results.length).toBe(TAB_IDS.length + 13);

    const firstSettings = results.findIndex((entry) => entry.group === "Settings");
    expect(firstSettings).toBe(TAB_IDS.length);
    expect(results.slice(0, firstSettings).every((entry) => entry.group === "Tab")).toBe(
      true,
    );
    expect(results.slice(firstSettings).every((entry) => entry.group === "Settings")).toBe(
      true,
    );
  });

  it("gives every Settings entry its section anchor", () => {
    const settings = ALL_VISIBLE.filter((entry) => entry.group === "Settings");
    expect(settings.every((entry) => entry.anchor === entry.id)).toBe(true);
    expect(settings.every((entry) => entry.tab === "settings")).toBe(true);
  });

  it("finds Account with password", () => {
    const results = searchJump(ALL_VISIBLE, "password");
    expect(results.map((entry) => entry.id)).toContain("settings-account");
    expect(results[0]?.label).toBe("Account");
  });

  it("finds Appearance with dark", () => {
    const results = searchJump(ALL_VISIBLE, "dark");
    expect(results.map((entry) => entry.id)).toContain("settings-appearance");
    expect(results[0]?.label).toBe("Appearance");
  });

  it("finds Stock with stock", () => {
    const results = searchJump(ALL_VISIBLE, "stock");
    expect(results[0]?.id).toBe("stock");
  });

  it("finds Report with waste", () => {
    const results = searchJump(ALL_VISIBLE, "waste");
    expect(results[0]?.id).toBe("report");
  });

  it("hides Settings and Team entries for staff", () => {
    const ids = STAFF_VISIBLE.map((entry) => entry.id);
    expect(ids).not.toContain("settings");
    expect(ids).not.toContain("team");
    expect(STAFF_VISIBLE.some((entry) => entry.group === "Settings")).toBe(false);
    expect(searchJump(STAFF_VISIBLE, "team")).toEqual([]);
    expect(searchJump(STAFF_VISIBLE, "appearance")).toEqual([]);
  });

  it("returns an empty list when nothing matches", () => {
    expect(searchJump(ALL_VISIBLE, "zzzz-no-section")).toEqual([]);
  });

  it("ranks a label start before a keyword match", () => {
    const results = searchJump(ALL_VISIBLE, "stock");
    const stock = results.findIndex((entry) => entry.id === "stock");
    const shop = results.findIndex((entry) => entry.id === "settings-shop");
    expect(stock).toBe(0);
    expect(shop).toBeGreaterThan(stock);
  });
});
