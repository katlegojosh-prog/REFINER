import type { Product } from "../data/types";
import { shortDate } from "../lib/format";
import { dateRule } from "../lib/rules";
import type { Planogram } from "../planogram/plan";
import { todayKey } from "./tasks";

/**
 * The three jobs of a shift, built only from the shop's own rows.
 *
 * Nothing is invented: a job that has nothing to do says so and shows as done.
 * A tick is stored with its time, on this phone, and the list starts fresh the
 * next day because the key carries the day.
 */

export type ShiftJobId = "rotate" | "dates" | "gaps";

export type ShiftJob = {
  id: ShiftJobId;
  title: string;
  detail: string;
  /** True when the shop's own rows leave nothing to do. */
  autoDone: boolean;
};

/** The line with the soonest date, or null when no line has a date. */
export function oldestDated(products: readonly Product[]): Product | null {
  let oldest: Product | null = null;
  for (const product of products) {
    if (dateRule(product.expiry, new Date(0)).days === null) continue;
    if (
      oldest === null ||
      product.expiry < oldest.expiry ||
      (product.expiry === oldest.expiry && product.name < oldest.name)
    ) {
      oldest = product;
    }
  }
  return oldest;
}

/**
 * Planogram cells that are drawn but have no product: the line has no stock
 * link, or the link points at a line that is gone.
 */
export function planGaps(
  plan: Planogram | null,
  products: readonly Product[],
): number {
  if (!plan) return 0;
  const known = new Set(products.map((product) => product.id));
  let gaps = 0;
  for (const fridge of plan.fridges) {
    for (const slot of fridge.slots) {
      if (!slot.productId || !known.has(slot.productId)) gaps += 1;
    }
  }
  return gaps;
}

function countLabel(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

export function buildShiftJobs({
  products,
  plan,
  now,
}: {
  products: readonly Product[];
  plan: Planogram | null;
  now: Date;
}): ShiftJob[] {
  const oldest = oldestDated(products);
  const needDate = products.filter(
    (product) => dateRule(product.expiry, now).state === "missing",
  ).length;
  const gaps = planGaps(plan, products);

  return [
    {
      id: "rotate",
      title: "Rotate stock",
      detail: oldest
        ? `Oldest dates to the front: ${oldest.name} · ${shortDate(oldest.expiry)}.`
        : "No dates on the shelf to rotate.",
      autoDone: oldest === null,
    },
    {
      id: "dates",
      title: "Check dates",
      detail:
        needDate === 0
          ? "All dates are set."
          : `${countLabel(needDate, "row needs", "rows need")} a date.`,
      autoDone: needDate === 0,
    },
    {
      id: "gaps",
      title: "Fill gaps",
      detail:
        gaps === 0
          ? "No gaps."
          : `${countLabel(gaps, "planogram cell has", "planogram cells have")} no product.`,
      autoDone: gaps === 0,
    },
  ];
}

/** How many of the three jobs are done: ticked today or nothing to do. */
export function shiftProgress(
  jobs: readonly ShiftJob[],
  ticks: Readonly<Partial<Record<ShiftJobId, string>>>,
): number {
  return jobs.filter((job) => job.autoDone || Boolean(ticks[job.id])).length;
}

/* ----------------------------------------------------------- the ticks */

export type ShiftTicks = Partial<Record<ShiftJobId, string>>;

const IDS: readonly ShiftJobId[] = ["rotate", "dates", "gaps"];

export function shiftKey(uid: string, now: Date): string {
  return `merchant.shift.${uid}.${todayKey(now)}`;
}

function logKey(uid: string): string {
  return `merchant.shift.log.${uid}`;
}

/** Today's ticks: job id to the time it was ticked. */
export function loadShiftTicks(uid: string, now: Date): ShiftTicks {
  try {
    const raw = window.localStorage.getItem(shiftKey(uid, now));
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (typeof parsed !== "object" || parsed === null) return {};
    const ticks: ShiftTicks = {};
    for (const id of IDS) {
      const at = (parsed as Record<string, unknown>)[id];
      if (typeof at === "string" && at.length > 0) ticks[id] = at;
    }
    return ticks;
  } catch {
    return {};
  }
}

export function saveShiftTicks(uid: string, now: Date, ticks: ShiftTicks): void {
  try {
    window.localStorage.setItem(shiftKey(uid, now), JSON.stringify(ticks));
  } catch {
    // A blocked store costs the ticks, not the shelf.
  }
}

export type ShiftLogEntry = { job: ShiftJobId; at: string };

/** One line per tick, kept on this phone so the log outlives the day. */
export function appendShiftLog(uid: string, job: ShiftJobId, at: string): void {
  try {
    const raw = window.localStorage.getItem(logKey(uid));
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    const list = Array.isArray(parsed) ? parsed : [];
    const next = [...list, { job, at }].slice(-500);
    window.localStorage.setItem(logKey(uid), JSON.stringify(next));
  } catch {
    // Nothing to do: the tick still shows for today.
  }
}

export function loadShiftLog(uid: string): ShiftLogEntry[] {
  try {
    const raw = window.localStorage.getItem(logKey(uid));
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is ShiftLogEntry => {
      if (typeof entry !== "object" || entry === null) return false;
      const value = entry as Partial<ShiftLogEntry>;
      return (
        typeof value.at === "string" &&
        typeof value.job === "string" &&
        IDS.includes(value.job as ShiftJobId)
      );
    });
  } catch {
    return [];
  }
}
