import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Store } from "../data/types";
import { LOCK_CHOICES } from "../lib/lock";
import { DEFAULT_SETTINGS } from "../settings/settings";
import { SettingsPanel, settingSections } from "./SettingsPanel";

const store = { id: "store-1", name: "Sediba Express", currency: "ZAR" } as unknown as Store;

function render(overrides: Record<string, unknown> = {}) {
  const props = {
    settings: DEFAULT_SETTINGS,
    update: () => {},
    uid: "uid-1",
    mode: "local",
    cloud: false,
    signedIn: false,
    store: null,
    countsThisWeek: 0,
    personName: "",
    login: "Local demo",
    onSaveName: () => {},
    onTour: () => {},
    learnOpen: false,
    lockMinutes: LOCK_CHOICES[0],
    canChangeLock: false,
    onLockMinutes: () => {},
    onSignOut: async () => {},
    ...overrides,
  };
  return renderToStaticMarkup(
    createElement(SettingsPanel, props as Parameters<typeof SettingsPanel>[0]),
  );
}

function menuHrefs(html: string): string[] {
  return [...html.matchAll(/<a[^>]*class="settings-nav__link"[^>]*href="#([^"]+)"/g)].flatMap(
    (match) => (match[1] ? [match[1]] : []),
  );
}

function targetIds(html: string): string[] {
  return [...html.matchAll(/<(?:section|div)[^>]*\bid="(settings-[a-z-]+)"/g)].flatMap(
    (match) => (match[1] ? [match[1]] : []),
  );
}

const STATES: Array<[string, Record<string, unknown>]> = [
  ["local, signed out", {}],
  ["local, signed in", { signedIn: true, store }],
  ["cloud, signed out", { mode: "firestore" }],
  ["cloud, signed in", { mode: "firestore", signedIn: true, store, cloud: true }],
];

describe("Settings jump menu", () => {
  for (const [name, overrides] of STATES) {
    it(`links only to sections on the page (${name})`, () => {
      const html = render(overrides);
      const hrefs = menuHrefs(html);
      const ids = targetIds(html);

      expect(hrefs.length).toBeGreaterThan(0);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      expect([...hrefs].sort()).toEqual([...ids].sort());
      expect(hrefs.length).toBe(ids.length);

      for (const href of hrefs) {
        expect(html).toContain(`id="${href}"`);
      }

      // Every target takes focus and is named for screen readers.
      for (const id of ids) {
        const tag = new RegExp(
          `<(?:section|div)[^>]*\\bid="${id}"[^>]*>`,
        ).exec(html)?.[0];
        expect(tag, `missing target ${id}`).toBeTruthy();
        expect(tag).toContain('tabindex="-1"');
        expect(tag).toMatch(/aria-(?:labelledby|label)="/);
      }
    });
  }

  it("renders the nav with its label and focus anchor", () => {
    const html = render({ signedIn: true, store });
    const nav = /<nav[^>]*id="settings-menu"[^>]*>/.exec(html)?.[0];
    expect(nav).toBeTruthy();
    expect(nav).toContain('class="settings-nav"');
    expect(nav).toContain('aria-label="Settings sections"');
    expect(nav).toContain('tabindex="-1"');
  });

  it("covers every live section when signed in in local mode", () => {
    const html = render({ signedIn: true, store });
    expect(menuHrefs(html)).toEqual(settingSections.map((section) => section.id));
    expect(html).toContain('<a class="settings-top link" href="#settings-menu">Back to settings menu</a>');
  });

  it("has no Telegram link without a signed-in store and no Backup link in the cloud", () => {
    const signedOut = render({});
    expect(menuHrefs(signedOut)).toContain("settings-backup");
    expect(menuHrefs(signedOut)).not.toContain("settings-telegram");

    const cloud = render({ mode: "firestore", signedIn: true, store, cloud: true });
    expect(menuHrefs(cloud)).toContain("settings-telegram");
    expect(menuHrefs(cloud)).not.toContain("settings-backup");
  });

  it("renders no aria-current before a pick", () => {
    const html = render({});
    expect(html).not.toContain('aria-current="location"');
  });
});
