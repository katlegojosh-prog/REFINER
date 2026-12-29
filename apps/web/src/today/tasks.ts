import { isLowStock, shelfPolicy } from "@refiner/contract";

import type { Product } from "../data/types";
import { dateRule } from "../lib/rules";

export type TaskKind = "expired" | "today" | "tomorrow" | "low";

export type TodayTask = {
  /** Stable across reloads, so a tick survives. */
  id: string;
  kind: TaskKind;
  title: string;
  detail: string;
  /** The one tap the line offers. */
  action: string;
  tone: "danger" | "warn";
  productId: string;
};

const MAX_SHOWN = 5;

/**
 * "Needs you now", built only from the shelf's own data.
 *
 * Whole-days-left decides the order, so the most overdue line is always first
 * and a delivery that was never checked in cannot hide behind a low count.
 */
export function buildTodayTasks(
  products: readonly Product[],
  now: Date,
): TodayTask[] {
  const tasks: TodayTask[] = [];

  for (const product of products) {
    const rule = dateRule(product.expiry, now);
    const days = rule.days;
    if (days === null) continue;

    if (rule.state === "expired") {
      tasks.push({
        id: `expired:${product.id}`,
        kind: "expired",
        title: product.name,
        detail: `Expired ${String(Math.abs(days))} ${Math.abs(days) === 1 ? "day" : "days"} ago · ${String(product.qty)} in stock`,
        action: "Pull",
        tone: "danger",
        productId: product.id,
      });
    } else if (rule.state === "today") {
      tasks.push({
        id: `today:${product.id}`,
        kind: "today",
        title: product.name,
        detail: `Expires ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${String(days)} days`} · ${String(product.qty)} in stock`,
        action: "Pull",
        tone: "danger",
        productId: product.id,
      });
    }
  }

  for (const product of products) {
    if (!isLowStock(product.qty)) continue;
    tasks.push({
      id: `low:${product.id}`,
      kind: "low",
      title: product.name,
      detail: `${String(product.qty)} left · low stock is ${String(shelfPolicy.lowStockUnits)} or fewer`,
      action: "Add stock",
      tone: "warn",
      productId: product.id,
    });
  }

  const rank: Record<TaskKind, number> = {
    expired: 0,
    today: 1,
    tomorrow: 2,
    low: 3,
  };

  return tasks.sort(
    (a, b) => rank[a.kind] - rank[b.kind] || a.title.localeCompare(b.title),
  );
}

/** The five most urgent tasks, with the ones already ticked left out. */
export function tasksToShow(
  tasks: readonly TodayTask[],
  done: readonly string[],
): TodayTask[] {
  return tasks.filter((task) => !done.includes(task.id)).slice(0, MAX_SHOWN);
}

/* ------------------------------------------------------- done for today */

export function todayKey(now: Date): string {
  const year = String(now.getFullYear()).padStart(4, "0");
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const dayN = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${dayN}`;
}

function tickKey(uid: string, now: Date): string {
  return `merchant.today.${uid}.${todayKey(now)}`;
}

export function loadDone(uid: string, now: Date): string[] {
  try {
    const raw = window.localStorage.getItem(tickKey(uid, now));
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    return [];
  }
}

export function saveDone(uid: string, now: Date, done: readonly string[]): void {
  try {
    window.localStorage.setItem(tickKey(uid, now), JSON.stringify(done));
  } catch {
    // A blocked store only costs the ticks; the shelf is untouched.
  }
}
