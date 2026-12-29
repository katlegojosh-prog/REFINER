import {
  DEFAULT_SHELF_POLICY,
  setShelfPolicy,
  type ShelfPolicy,
} from "@refiner/contract";

/** The app's name. It never changes; the shop name beside it does. */
export const APP_NAME = "The Merchant";

export type Mode = "light" | "dark" | "phone";
export type Scheme = "spar" | "fresh" | "calm" | "contrast";
export type TextSize = "normal" | "large" | "xlarge";
export type Density = "comfy" | "compact";

export type Appearance = {
  mode: Mode;
  scheme: Scheme;
  textSize: TextSize;
  density: Density;
  photos: boolean;
  freshnessStrip: boolean;
  motion: boolean;
};

export type Notifications = {
  expiryWarnings: boolean;
  reminderTime: string;
  quietFrom: string;
  quietTo: string;
  /** The one tip card on Today. */
  tips: boolean;
};

export type Learn = {
  /** The lesson card on Today, and the day's slots. */
  enabled: boolean;
};

export type Helper = {
  /** The Ask button on Today. Off hides it; nothing else changes. */
  enabled: boolean;
};

/**
 * The shop's own pick-lists for the product form. The order is the order the
 * owner added them, and the same order the form shows.
 */
export type Lists = {
  sizes: string[];
  categories: string[];
};

export const DEFAULT_SIZES = [
  "300 ml",
  "440 ml",
  "1 L",
  "1.5 L",
  "2 L",
  "2.25 L",
];

/** One value for every product family the app already tints in the planogram. */
export const DEFAULT_CATEGORIES = [
  "Drinks",
  "Dairy",
  "Bakery",
  "Produce",
  "Household",
  "Other",
];

export type ShopSettings = {
  /** Empty means "use the shop record". */
  name: string;
  currency: string;
  address: string;
  lowStockUnits: number;
  urgentDays: number;
};

export type Settings = {
  lists: Lists;
  appearance: Appearance;
  notifications: Notifications;
  learn: Learn;
  helper: Helper;
  shop: ShopSettings;
};

export const SCHEME_LABEL: Record<Scheme, string> = {
  spar: "SPAR yellow",
  fresh: "Fresh green",
  calm: "Calm blue",
  contrast: "High contrast",
};

export const MODE_LABEL: Record<Mode, string> = {
  light: "Light",
  dark: "Dark",
  phone: "Follow my phone",
};

export const TEXT_SIZE_LABEL: Record<TextSize, string> = {
  normal: "Normal",
  large: "Large",
  xlarge: "Extra large",
};

export const DENSITY_LABEL: Record<Density, string> = {
  comfy: "Comfortable",
  compact: "Compact",
};

export const DEFAULT_SETTINGS: Settings = {
  lists: {
    sizes: [...DEFAULT_SIZES],
    categories: [...DEFAULT_CATEGORIES],
  },
  appearance: {
    mode: "phone",
    scheme: "spar",
    textSize: "normal",
    density: "comfy",
    photos: true,
    freshnessStrip: true,
    motion: false,
  },
  notifications: {
    expiryWarnings: true,
    reminderTime: "07:30",
    quietFrom: "20:00",
    quietTo: "06:30",
    tips: true,
  },
  learn: {
    enabled: true,
  },
  helper: {
    enabled: true,
  },
  shop: {
    name: "",
    currency: "",
    address: "",
    lowStockUnits: DEFAULT_SHELF_POLICY.lowStockUnits,
    urgentDays: DEFAULT_SHELF_POLICY.urgentDays,
  },
};

const DEVICE_KEY = "merchant.settings.device.v1";
const accountKey = (uid: string): string => `merchant.settings.account.${uid}.v1`;

function timeOr(value: unknown, fallback: string): string {
  return typeof value === "string" && /^\d{2}:\d{2}$/.test(value) ? value : fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function pick<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function text(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

/** Read a stored blob without trusting a byte of it. */
const MAX_LIST_VALUES = 60;
const MAX_LIST_TEXT = 40;

/** A stored list, cleaned: strings only, no blanks, no copies, capped. */
function cleanList(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const values: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const value = entry.trim().slice(0, MAX_LIST_TEXT);
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    values.push(value);
    if (values.length >= MAX_LIST_VALUES) break;
  }
  return values;
}

function listOr(raw: unknown, fallback: readonly string[]): string[] {
  return cleanList(raw) ?? [...fallback];
}

/** Add one value at the end. A blank or an existing value changes nothing. */
export function withAdded(values: string[], value: string): string[] {
  const clean = value.trim().slice(0, MAX_LIST_TEXT);
  if (!clean) return values;
  if (values.some((entry) => entry.toLowerCase() === clean.toLowerCase())) {
    return values;
  }
  return [...values, clean];
}

export function withRemoved(values: string[], value: string): string[] {
  const key = value.trim().toLowerCase();
  return values.filter((entry) => entry.toLowerCase() !== key);
}

/**
 * Add every value a product already has that the list does not. Nothing in
 * Stock loses a size or a category when the lists are first read.
 */
export function withMissing(values: string[], extras: readonly string[]): string[] {
  let next = values;
  for (const extra of extras) next = withAdded(next, extra);
  return next;
}

export function readSettings(raw: unknown): Settings {
  const source = (raw ?? {}) as Partial<Settings>;
  const appearance = (source.appearance ?? {}) as Partial<Appearance>;
  const notifications = (source.notifications ?? {}) as Partial<Notifications>;
  const learn = (source.learn ?? {}) as Partial<Learn>;
  const helper = (source.helper ?? {}) as Partial<Helper>;
  const shop = (source.shop ?? {}) as Partial<ShopSettings>;
  const lists = (source.lists ?? {}) as Partial<Lists>;
  const base = DEFAULT_SETTINGS;

  return {
    lists: {
      sizes: listOr(lists.sizes, base.lists.sizes),
      categories: listOr(lists.categories, base.lists.categories),
    },
    appearance: {
      mode: pick(appearance.mode, ["light", "dark", "phone"], base.appearance.mode),
      scheme: pick(
        appearance.scheme,
        ["spar", "fresh", "calm", "contrast"],
        base.appearance.scheme,
      ),
      textSize: pick(
        appearance.textSize,
        ["normal", "large", "xlarge"],
        base.appearance.textSize,
      ),
      density: pick(
        appearance.density,
        ["comfy", "compact"],
        base.appearance.density,
      ),
      photos: flag(appearance.photos, base.appearance.photos),
      freshnessStrip: flag(
        appearance.freshnessStrip,
        base.appearance.freshnessStrip,
      ),
      motion: flag(appearance.motion, base.appearance.motion),
    },
    notifications: {
      expiryWarnings: flag(
        notifications.expiryWarnings,
        base.notifications.expiryWarnings,
      ),
      reminderTime: timeOr(
        notifications.reminderTime,
        base.notifications.reminderTime,
      ),
      quietFrom: timeOr(notifications.quietFrom, base.notifications.quietFrom),
      quietTo: timeOr(notifications.quietTo, base.notifications.quietTo),
      tips: flag(notifications.tips, base.notifications.tips),
    },
    learn: {
      enabled: flag(learn.enabled, base.learn.enabled),
    },
    helper: {
      enabled: flag(helper.enabled, base.helper.enabled),
    },
    shop: {
      name: text(shop.name, base.shop.name),
      currency: text(shop.currency, base.shop.currency),
      address: text(shop.address, base.shop.address),
      lowStockUnits: Math.max(
        0,
        Math.round(numberOr(shop.lowStockUnits, base.shop.lowStockUnits)),
      ),
      urgentDays: Math.max(
        0,
        Math.round(numberOr(shop.urgentDays, base.shop.urgentDays)),
      ),
    },
  };
}

function readKey(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

/** What the device knows before anyone signs in. */
export function loadDeviceSettings(): Settings {
  return readSettings(readKey(DEVICE_KEY));
}

/**
 * The account copy wins over the device copy, so a new phone picks up the
 * choices the person made. With no signed-in account it is the device copy.
 */
export function loadSettings(uid: string | null): Settings {
  const device = loadDeviceSettings();
  if (!uid) return device;
  const account = readKey(accountKey(uid));
  return account ? readSettings(account) : device;
}

function writeKey(key: string, settings: Settings): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(settings));
  } catch {
    // A full or blocked store must not break the screen; the choice still
    // applies for this session.
  }
}

export function saveToDevice(settings: Settings): void {
  writeKey(DEVICE_KEY, settings);
}

export function saveToAccount(uid: string, settings: Settings): void {
  writeKey(accountKey(uid), settings);
}

/** A short, stable name for this device, shown on the Account group. */
export function deviceName(): string {
  const agent = navigator.userAgent;
  if (/Android/i.test(agent)) return "Android phone";
  if (/iPhone|iPad/i.test(agent)) return "iPhone or iPad";
  if (/Macintosh/i.test(agent)) return "Mac";
  if (/Windows/i.test(agent)) return "Windows computer";
  if (/Linux/i.test(agent)) return "Linux computer";
  return "This browser";
}

export function prefersDark(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

export function isDark(appearance: Appearance): boolean {
  return appearance.mode === "dark" || (appearance.mode === "phone" && prefersDark());
}

/**
 * Put the choices on the document. Every colour, size and gap comes from these
 * data attributes through CSS variables, so one write restyles every screen.
 */
export function applyAppearance(appearance: Appearance): void {
  const root = document.documentElement;
  root.dataset.theme = isDark(appearance) ? "dark" : "light";
  root.dataset.scheme = appearance.scheme;
  root.dataset.text = appearance.textSize;
  root.dataset.density = appearance.density;
  root.dataset.motion = appearance.motion ? "on" : "off";
  root.dataset.photos = appearance.photos ? "on" : "off";
  root.dataset.strip = appearance.freshnessStrip ? "on" : "off";
}

/** The shop numbers are the app's numbers: write them into the live policy. */
export function applyShopPolicy(shop: ShopSettings): ShelfPolicy {
  return setShelfPolicy({
    urgentDays: shop.urgentDays,
    lowStockUnits: shop.lowStockUnits,
  });
}
