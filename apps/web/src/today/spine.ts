import { isLowStock, shelfPolicy } from "@refiner/contract";

import { byExpiry, type Product } from "../data/types";
import { dateFromChip } from "../lib/dates";
import { shortDate } from "../lib/format";
import { dateRule, type Tone } from "../lib/rules";

/**
 * The shelf spine: fourteen days, one column for each day.
 *
 * A column's height is the number of lines whose date falls on that day, and
 * its colour is the date rule's own tone, so the spine never disagrees with a
 * row. Nothing is stored: the spine is worked out from the shelf each time.
 */

export const SPINE_DAYS = 14;

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

function dayWords(day: string): { letter: string; title: string } {
  const at = new Date(`${day}T00:00:00.000Z`);
  const index = Number.isNaN(at.getTime()) ? 0 : at.getUTCDay();
  return {
    letter: LETTERS[index] ?? "?",
    title: `${(WEEKDAYS[index] ?? "").slice(0, 3)} ${shortDate(day)}`.trim(),
  };
}

export type SpineDay = {
  /** 0 is today, 13 is thirteen days from now. */
  offset: number;
  /** The column's own `YYYY-MM-DD`. */
  date: string;
  count: number;
  tone: Tone;
  /** One letter for the weekday, for the small label under the count. */
  letter: string;
  /** The day of the month, e.g. "18". */
  dayOfMonth: string;
  /** "Thu 18 Dec", the words the ledger heading uses. */
  title: string;
};

/** Fourteen columns, today first. Overdue lines are not on the axis. */
export function buildSpine(
  products: readonly Product[],
  now: Date,
): SpineDay[] {
  const days: SpineDay[] = [];

  for (let offset = 0; offset < SPINE_DAYS; offset += 1) {
    const date = dateFromChip(offset, now);
    let count = 0;
    for (const product of products) {
      if (dateRule(product.expiry, now).days === offset) count += 1;
    }
    const words = dayWords(date);
    days.push({
      offset,
      date,
      count,
      tone: dateRule(date, now).tone,
      letter: words.letter,
      dayOfMonth: String(Number(date.slice(8, 10))),
      title: words.title,
    });
  }

  return days;
}

/* --------------------------------------------------------- the shop line */

export type SpineFigures = {
  /** Lines whose date is today. */
  today: number;
  /** Lines already past their date. Not on the axis, so they are said here. */
  past: number;
  low: number;
  lines: number;
  units: number;
  /** Lines with no date at all. Never counted as late. */
  missing: number;
};

export function spineFigures(
  products: readonly Product[],
  now: Date,
): SpineFigures {
  let today = 0;
  let past = 0;
  let low = 0;
  let units = 0;
  let missing = 0;

  for (const product of products) {
    const days = dateRule(product.expiry, now).days;
    if (days === null) missing += 1;
    else if (days < 0) past += 1;
    else if (days === 0) today += 1;
    if (isLowStock(product.qty)) low += 1;
    units += product.qty;
  }

  return { today, past, low, lines: products.length, units, missing };
}

/* ------------------------------------------------------------- the ledger */

export type LedgerGroup = {
  id: string;
  /** The sticky day marker. */
  title: string;
  lines: Product[];
};

type Bucket = {
  id: string;
  title: string;
  holds: (days: number | null) => boolean;
};

const PAST: Bucket = {
  id: "past",
  title: "Past the date",
  holds: (days) => days !== null && days < 0,
};

const MISSING: Bucket = {
  id: "missing",
  title: "Date missing",
  holds: (days) => days === null,
};

function bucketsFor(now: Date, picked: number | null): Bucket[] {
  if (picked !== null) {
    const date = dateFromChip(picked, now);
    return [
      PAST,
      {
        id: `day-${String(picked)}`,
        title: dayWords(date).title,
        holds: (days) => days === picked,
      },
    ];
  }

  return [
    PAST,
    { id: "today", title: "Today", holds: (days) => days === 0 },
    {
      id: "hours",
      title: "Within 48 hours",
      holds: (days) => days === 1,
    },
    {
      id: "week",
      title: "This week",
      holds: (days) =>
        days !== null && days >= 2 && days <= shelfPolicy.soonDays,
    },
    {
      id: "later",
      title: "Later",
      holds: (days) => days !== null && days > shelfPolicy.soonDays,
    },
    MISSING,
  ];
}

/**
 * The lines under the spine, soonest date first. With no column picked the
 * ledger holds every line; with a column picked it holds that day.
 */
export function ledgerGroups(
  products: readonly Product[],
  now: Date,
  picked: number | null,
): LedgerGroup[] {
  const sorted = [...products].sort(byExpiry);

  return bucketsFor(now, picked)
    .map((bucket) => ({
      id: bucket.id,
      title: bucket.title,
      lines: sorted.filter((product) =>
        bucket.holds(dateRule(product.expiry, now).days),
      ),
    }))
    .filter((group) => group.lines.length > 0);
}

/** "2 lines", or "1 line". */
export function lineCount(count: number): string {
  return `${String(count)} ${count === 1 ? "line" : "lines"}`;
}
