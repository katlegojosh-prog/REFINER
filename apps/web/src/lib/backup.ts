/**
 * One file with everything this phone keeps about the shop: the shop record,
 * its stock, counts, plans and checks, plus the notes the app writes here.
 *
 * The file is plain JSON, so it opens in any text editor. Only the app's own
 * keys are saved and only the app's own keys are read back, so a stray key in
 * a file cannot land in this browser.
 */

export const BACKUP_FORMAT = "the-merchant-backup";
export const BACKUP_VERSION = 1;

const SHOP_KEY = "refiner.shop.v4";
const PHONE_PREFIX = "merchant.";
/** A test switch for the demo seed. It is not shop data. */
const SKIP = new Set(["merchant.demo.skipSeed"]);

export type Backup = {
  format: string;
  version: number;
  savedAt: string;
  shop: string;
  data: Record<string, string>;
};

/** The part of localStorage this module needs, so a test can stand in. */
type Storage = {
  readonly length: number;
  key: (index: number) => string | null;
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

/** One test for save and load, so the two can never disagree. */
export function isShopKey(key: string): boolean {
  if (SKIP.has(key)) return false;
  return key === SHOP_KEY || key.startsWith(PHONE_PREFIX);
}

/** Every key this app owns on this phone, in a stable order. */
export function shopKeys(storage: Storage = window.localStorage): string[] {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key && isShopKey(key)) keys.push(key);
  }
  return keys.sort();
}

/** The whole shop, as one object. */
export function buildBackup(
  now: Date,
  shopName: string,
  storage: Storage = window.localStorage,
): Backup {
  const data: Record<string, string> = {};
  for (const key of shopKeys(storage)) {
    const value = storage.getItem(key);
    if (typeof value === "string") data[key] = value;
  }
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    savedAt: now.toISOString(),
    shop: shopName,
    data,
  };
}

/** The file's text. Indented, so a person can read it. */
export function backupText(
  now: Date,
  shopName: string,
  storage: Storage = window.localStorage,
): string {
  return JSON.stringify(buildBackup(now, shopName, storage), null, 2);
}

/** "sediba-express-backup-2026-12-13.json", or "shop-backup-…" with no name. */
export function backupFileName(shopName: string, now: Date): string {
  const slug = shopName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "shop"}-backup-${now.toISOString().slice(0, 10)}.json`;
}

/**
 * Read a file's text. Every refusal is one line: what happened, and what to do
 * next. An unknown key inside a good file is dropped without a word.
 */
export function readBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("This is not a backup file from The Merchant. Pick a file you saved here.");
  }
  if (typeof raw !== "object" || raw === null) {
    throw new Error("This is not a backup file from The Merchant. Pick a file you saved here.");
  }

  const file = raw as Partial<Backup>;
  if (file.format !== BACKUP_FORMAT) {
    throw new Error("This is not a backup file from The Merchant. Pick a file you saved here.");
  }
  if (typeof file.version !== "number" || Number.isNaN(file.version)) {
    throw new Error("This file is damaged. Pick another backup file.");
  }
  if (file.version > BACKUP_VERSION) {
    throw new Error("This backup comes from a newer version of the app. Reload the app, then try again.");
  }
  if (typeof file.data !== "object" || file.data === null) {
    throw new Error("This file is damaged. Pick another backup file.");
  }

  const data: Record<string, string> = {};
  for (const [key, value] of Object.entries(file.data as Record<string, unknown>)) {
    if (!isShopKey(key)) continue;
    if (typeof value !== "string") {
      throw new Error("This file is damaged. Pick another backup file.");
    }
    data[key] = value;
  }
  if (Object.keys(data).length === 0) {
    throw new Error("This backup has no shop data in it. Pick another backup file.");
  }

  return {
    format: BACKUP_FORMAT,
    version: file.version,
    savedAt: typeof file.savedAt === "string" ? file.savedAt : "",
    shop: typeof file.shop === "string" ? file.shop : "",
    data,
  };
}

/** Put the file's shop data back on this phone. Returns how many keys it wrote. */
export function applyBackup(
  backup: Backup,
  storage: Storage = window.localStorage,
): number {
  const keys = Object.keys(backup.data);
  for (const key of keys) storage.setItem(key, backup.data[key] as string);
  return keys.length;
}

/** Save the file through the browser's own download, like the CSV export. */
export function saveBackup(shopName: string, now: Date): void {
  const blob = new Blob([backupText(now, shopName)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = backupFileName(shopName, now);
  anchor.click();
  URL.revokeObjectURL(url);
}
