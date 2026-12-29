import { daysUntil, shelfPolicy } from "@refiner/contract";

import type { MarkdownRecord, Product } from "../data/types";
import { startOfWeek } from "../money/waste";
import { countSavesThisWeek, type CountSave } from "./saves";

/**
 * The two rules the whole app shares.
 *
 * A shelf date becomes one colour and one label here, never in a screen: the
 * row dot, the Today counts, the freshness strip, the filters and the shift
 * list all read this function. The week's saved money is worked out here too.
 * If a number or a word changes, it changes in this file once.
 */

export type Tone = "danger" | "warn" | "soon" | "ok" | "muted";

/** What a date means today. `missing` means no date is known yet. */
export type DateState =
  | "expired"
  | "today"
  | "tomorrow"
  | "soon"
  | "later"
  | "missing";

export type DateRule = {
  state: DateState;
  /** Whole days from today, or null when there is no date. */
  days: number | null;
  tone: Tone;
  /** The words on the row. */
  label: string;
};

/**
 * The one date rule.
 *
 * Red for a date that needs action now (expired, today, tomorrow), amber for
 * this week, green for later. A missing date is grey, never red: nothing is
 * known to be wrong, so the app must not shout.
 */
export function dateRule(expiry: string, now: Date): DateRule {
  const days = daysUntil(expiry, now);
  if (days === null) {
    return { state: "missing", days: null, tone: "muted", label: "Date missing" };
  }
  if (days < 0) {
    return { state: "expired", days, tone: "danger", label: "Expired" };
  }
  if (days <= 2) {
    return { state: "today", days, tone: "danger", label: "Check today" };
  }
  return { state: "later", days, tone: "ok", label: `${String(days)}D` };
}

/* ------------------------------------------------------------ the money */

/** Three saves is the smallest week that can support a figure. */
export const MIN_COUNTS_FOR_FIGURE = 3;

export type SavedFigure = {
  /** False when there are too few counts: show the "not enough data" line. */
  enough: boolean;
  /** Money marked down plus money sold before its date, this week. */
  value: number;
  counts: number;
  markdowns: number;
  /** Counts still needed before a figure can be shown. */
  stillNeeded: number;
};

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * The one money rule: what the shop kept this week.
 *
 * Only figures the app already records are used, never a guess:
 * - money marked down: the price cut on each marked-down line, times the units
 *   on the shelf (the markdown record keeps both prices).
 * - money sold before its date: units that left the shelf in a saved count on a
 *   line that was not yet past its date, valued at cost.
 *
 * A week with fewer than three counts has too little data for a figure.
 */
export function savedThisWeek({
  products,
  markdowns,
  saves,
  now,
}: {
  products: readonly Product[];
  markdowns: readonly MarkdownRecord[];
  saves: readonly CountSave[];
  now: Date;
}): SavedFigure {
  const from = startOfWeek(now).getTime();
  const weekSaves = countSavesThisWeek(saves, now);
  const weekMarkdowns = markdowns.filter((markdown) => {
    const at = Date.parse(markdown.at);
    return Number.isFinite(at) && at >= from;
  });

  let markedDown = 0;
  for (const markdown of weekMarkdowns) {
    const product = products.find((entry) => entry.id === markdown.productId);
    if (!product) continue;
    const cut = markdown.oldSell - markdown.newSell;
    if (cut > 0) markedDown += cut * product.qty;
  }

  let soldBeforeDate = 0;
  for (const save of weekSaves) {
    const removed = save.before - save.after;
    if (removed <= 0) continue;
    const rule = dateRule(save.expiry, new Date(save.at));
    if (rule.days === null || rule.days < 0) continue;
    soldBeforeDate += removed * Math.max(0, save.buy);
  }

  const counts = weekSaves.length;
  const enough = counts >= MIN_COUNTS_FOR_FIGURE;

  return {
    enough,
    value: round2(markedDown + soldBeforeDate),
    counts,
    markdowns: weekMarkdowns.length,
    stillNeeded: Math.max(0, MIN_COUNTS_FOR_FIGURE - counts),
  };
}
