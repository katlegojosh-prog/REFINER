import { isLowStock } from "@refiner/contract";

import type { Product } from "../data/types";
import { dateRule } from "../lib/rules";
import type { LessonTarget } from "../content/lessons";

/**
 * Tips come from the app's own data with plain rules. No service, no model:
 * the same shelf always gives the same tip.
 */
export type Tip = {
  id: string;
  text: string;
  actionLabel: string;
  action: LessonTarget;
  /** Which stock filter the action should open, when it opens Stock. */
  filter?: "expired" | "low" | "soon";
};

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

export function tipCandidates(
  products: readonly Product[],
  now: Date,
): Tip[] {
  const tips: Tip[] = [];
  const expired = products.filter(
    (product) => dateRule(product.expiry, now).state === "expired",
  ).length;
  const thisWeek = products.filter((product) => {
    const rule = dateRule(product.expiry, now);
    return rule.days !== null && rule.days >= 0 && rule.days <= 7;
  }).length;
  const low = products.filter((product) => isLowStock(product.qty)).length;

  if (products.length === 0) {
    tips.push({
      id: "tip:empty",
      text: "The shelf is empty. Add your first line to start the record.",
      actionLabel: "Add a line",
      action: "add",
    });
    return tips;
  }

  if (expired > 0) {
    tips.push({
      id: "tip:expired",
      text: `${String(expired)} ${expired === 1 ? "line is" : "lines are"} past the date. Pull ${expired === 1 ? "it" : "them"} and write ${expired === 1 ? "it" : "them"} off.`,
      actionLabel: "See expired",
      action: "stock",
      filter: "expired",
    });
  }

  if (thisWeek >= 4) {
    tips.push({
      id: "tip:markdown",
      text: `${String(thisWeek)} lines expire in the next 7 days. Type a markdown list?`,
      actionLabel: "Open the report",
      action: "report",
    });
  }

  if (low > 0) {
    tips.push({
      id: "tip:low",
      text: `${String(low)} ${low === 1 ? "line is" : "lines are"} low. Add stock before the next busy day.`,
      actionLabel: "See low stock",
      action: "stock",
      filter: "low",
    });
  }

  const newest = products.reduce<string>((latest, product) => {
    return product.createdAt > latest ? product.createdAt : latest;
  }, "");

  if (!newest || now.getTime() - new Date(newest).getTime() > THREE_DAYS_MS) {
    tips.push({
      id: "tip:stale",
      text: "No line added for three days. Is the shelf covered?",
      actionLabel: "Add a line",
      action: "add",
    });
  }

  return tips;
}

/** One tip: not dismissed for good, and not already shown today. */
export function pickTip(
  candidates: readonly Tip[],
  dismissed: readonly string[],
  seenToday: readonly string[],
): Tip | null {
  return (
    candidates.find(
      (tip) => !dismissed.includes(tip.id) && !seenToday.includes(tip.id),
    ) ?? null
  );
}

/* ------------------------------------------------- storage for the tips */

function readList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: readonly string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Nothing to do: the tip just shows again next time.
  }
}

export const dismissedKey = (uid: string): string =>
  `merchant.tips.dismissed.${uid}`;

export const seenKey = (uid: string, day: string): string =>
  `merchant.tips.seen.${uid}.${day}`;

export function loadDismissed(uid: string): string[] {
  return readList(dismissedKey(uid));
}

export function saveDismissed(uid: string, ids: readonly string[]): void {
  writeList(dismissedKey(uid), ids);
}

export function loadSeen(uid: string, day: string): string[] {
  return readList(seenKey(uid, day));
}

export function saveSeen(uid: string, day: string, ids: readonly string[]): void {
  writeList(seenKey(uid, day), ids);
}
