import { describe, expect, it } from "vitest";

import { DEFAULT_SIZES, DEFAULT_SETTINGS, readSettings, withAdded, withRemoved } from "./settings";

describe("readSettings", () => {
  it("gives the defaults for nothing stored", () => {
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("comes with the default size and category lists", () => {
    expect(readSettings(null).lists).toEqual({
      sizes: DEFAULT_SIZES,
      categories: DEFAULT_SETTINGS.lists.categories,
    });
    expect(DEFAULT_SIZES).toEqual([
      "300 ml",
      "440 ml",
      "1 L",
      "1.5 L",
      "2 L",
      "2.25 L",
    ]);
  });

  it("adds a value at the end and removes it again", () => {
    const once = withAdded(DEFAULT_SIZES, "500 ml");
    expect(once.at(-1)).toBe("500 ml");
    expect(once).toHaveLength(DEFAULT_SIZES.length + 1);

    // The same value twice, in any case, is still one value.
    expect(withAdded(once, "500 ML")).toBe(once);
    expect(withAdded(once, "  ")).toBe(once);

    const removed = withRemoved(once, "300 ml");
    expect(removed).not.toContain("300 ml");
    expect(removed).toHaveLength(DEFAULT_SIZES.length);
  });

  it("cleans a stored list and only defaults a list that is missing", () => {
    const stored = readSettings({ lists: { sizes: [" 2 kg ", "", "2 kg"] } });
    expect(stored.lists.sizes).toEqual(["2 kg"]);
    // A stored list with nothing left stays empty; it does not come back.
    expect(stored.lists.categories).toEqual(DEFAULT_SETTINGS.lists.categories);
    expect(readSettings({ lists: { categories: [] } }).lists.categories).toEqual(
      [],
    );
  });

  it("keeps a value the person really picked", () => {
    const settings = readSettings({
      appearance: { mode: "dark", scheme: "calm", textSize: "large" },
    });
    expect(settings.appearance.mode).toBe("dark");
    expect(settings.appearance.scheme).toBe("calm");
    expect(settings.appearance.textSize).toBe("large");
    // Untouched keys fall back, so an older stored blob still works.
    expect(settings.appearance.density).toBe(DEFAULT_SETTINGS.appearance.density);
  });

  it("rejects a value that is not one of the choices", () => {
    const settings = readSettings({
      appearance: { mode: "sepia", scheme: "purple", density: "huge" },
    });
    expect(settings.appearance.mode).toBe(DEFAULT_SETTINGS.appearance.mode);
    expect(settings.appearance.scheme).toBe(DEFAULT_SETTINGS.appearance.scheme);
    expect(settings.appearance.density).toBe(
      DEFAULT_SETTINGS.appearance.density,
    );
  });

  it("keeps the shop numbers whole and never negative", () => {
    const settings = readSettings({
      shop: { lowStockUnits: -4, urgentDays: 3.6 },
    });
    expect(settings.shop.lowStockUnits).toBe(0);
    expect(settings.shop.urgentDays).toBe(4);
  });

  it("keeps a reminder time only when it is a time", () => {
    expect(readSettings({ notifications: { reminderTime: "7am" } }).notifications.reminderTime).toBe(
      DEFAULT_SETTINGS.notifications.reminderTime,
    );
    expect(readSettings({ notifications: { reminderTime: "06:15" } }).notifications.reminderTime).toBe(
      "06:15",
    );
  });
});
