import { startOfWeek } from "../money/waste";

/**
 * A saved count, kept on this device. The app already saves the count itself;
 * this journal only remembers that the save happened, and what moved, so the
 * "Saved this week" figure and the Settings line can count real saves.
 *
 * No new service: one key in the same local storage the app already uses.
 */
export type CountSave = {
  at: string;
  productId: string;
  name: string;
  /** The person's saved name, or "" when it was skipped. */
  by: string;
  /** The sign-in label, shown after the name. */
  login: string;
  /** Units on the shelf before the save. */
  before: number;
  /** Units on the shelf after the save. */
  after: number;
  /** Cost price at the time of the save, for the money figure. */
  buy: number;
  /** The date that was saved, or "" when the date is not known. */
  expiry: string;
};

const LIMIT = 500;

function key(uid: string, storeId: string): string {
  return `merchant.counts.${uid}.${storeId}`;
}

/** The saved counts for this person and store, oldest first. */
export function loadCountSaves(uid: string, storeId: string): CountSave[] {
  try {
    const raw = window.localStorage.getItem(key(uid, storeId));
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is CountSave => {
      if (typeof entry !== "object" || entry === null) return false;
      const save = entry as Partial<CountSave>;
      return (
        typeof save.at === "string" &&
        typeof save.productId === "string" &&
        typeof save.before === "number" &&
        typeof save.after === "number"
      );
    });
  } catch {
    return [];
  }
}

/** Write one save. A blocked store only loses the journal, not the count. */
export function recordCountSave(
  uid: string,
  storeId: string,
  save: CountSave,
): void {
  try {
    const list = [...loadCountSaves(uid, storeId), save].slice(-LIMIT);
    window.localStorage.setItem(key(uid, storeId), JSON.stringify(list));
  } catch {
    // Nothing to do: the count itself is already saved by the repository.
  }
}

/** The saves that happened this week, Monday 00:00 UTC onwards. */
export function countSavesThisWeek(
  saves: readonly CountSave[],
  now: Date,
): CountSave[] {
  const from = startOfWeek(now).getTime();
  return saves.filter((save) => {
    const at = Date.parse(save.at);
    return Number.isFinite(at) && at >= from;
  });
}
