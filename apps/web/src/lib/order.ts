import { isLowStock } from "@refiner/contract";

import type { Product } from "../data/types";
import type { CountSave } from "./saves";

/**
 * The order hint, built only from count saves the app already keeps.
 *
 * Units used a day: the drop in the unit count over the last seven days,
 * divided by the number of days that have a count. No service and no invented
 * number: a product with fewer than three counts says so instead.
 */

export const COUNTS_FOR_USAGE = 3;
export const NEED_COUNTS = "Need 3 more counts";
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const PLAN_DAYS = 7;

export type Usage = {
  /** Count saves inside the seven-day window. */
  counts: number;
  /** True once there are at least three counts. */
  enough: boolean;
  /** Whole units a day. Zero when enough counts show no drop. */
  perDay: number;
  /** Whole units to buy for seven days. */
  buy7: number;
};

/** The unit drop over the last seven days, and the days that had a count. */
export function usageFor(
  saves: readonly CountSave[],
  productId: string,
  now: Date,
): Usage {
  const from = now.getTime() - WINDOW_MS;
  const inWindow = saves.filter((save) => {
    if (save.productId !== productId) return false;
    const at = Date.parse(save.at);
    return Number.isFinite(at) && at >= from && at <= now.getTime();
  });

  const days = new Set(
    inWindow.map((save) => save.at.slice(0, 10)),
  );
  const dropped = inWindow.reduce(
    (sum, save) => sum + Math.max(0, save.before - save.after),
    0,
  );

  const enough = inWindow.length >= COUNTS_FOR_USAGE;
  const perDay =
    enough && days.size > 0 ? Math.round(dropped / days.size) : 0;
  const buy7 = enough ? Math.ceil(perDay * PLAN_DAYS) : 0;

  return { counts: inWindow.length, enough, perDay, buy7 };
}

/** "Use about 4 a day. Buy about 28 for 7 days." No decimals. */
export function usageLine(usage: Usage): string {
  return `Use about ${String(usage.perDay)} a day. Buy about ${String(
    usage.buy7,
  )} for 7 days.`;
}

export type OrderLine = {
  id: string;
  name: string;
  size: string;
  qty: number;
  usage: Usage;
};

/** Every line at or under the low stock number, with its own usage. */
export function orderLines(
  products: readonly Product[],
  saves: readonly CountSave[],
  now: Date,
): OrderLine[] {
  return products
    .filter((product) => isLowStock(product.qty))
    .map((product) => ({
      id: product.id,
      name: product.name,
      size: product.size,
      qty: product.qty,
      usage: usageFor(saves, product.id, now),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** True when a line has three days of stock or fewer. */
export function orderByThursday(lines: readonly OrderLine[]): boolean {
  return lines.some((line) => {
    if (!line.usage.enough || line.usage.perDay <= 0) return false;
    return line.qty / line.usage.perDay <= 3;
  });
}
