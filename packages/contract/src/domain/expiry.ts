/**
 * Expiry arithmetic and the shop-floor report.
 *
 * Pure and clock-injected: every function that needs "today" takes a `Date`.
 * That is what makes a shelf-status bug reproducible in a test instead of
 * "works on my machine, in this timezone, after midnight".
 */

import { isLowStock, shelfPolicy } from "./shelfPolicy.js";
import { DEFAULT_CURRENCY } from "./tenant.js";

export type ExpiryStatus = "expired" | "urgent" | "soon" | "ok" | "unknown";

const MS_PER_DAY = 86_400_000;

export type CalendarDate = { year: number; month: number; day: number };

/**
 * Parse `YYYY-MM-DD` as a calendar date, rejecting impossible days
 * (2026-02-31) rather than silently rolling over to March.
 */
export function parseCalendarDate(value: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const year = Number(match[1] ?? NaN);
  const month = Number(match[2] ?? NaN);
  const day = Number(match[3] ?? NaN);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

/**
 * Whole days from today's UTC calendar date to the expiry date.
 *
 * Negative means already expired, 0 means expires today. `null` means the
 * expiry is missing or impossible. UTC is used for both ends so the answer does
 * not change when the machine's timezone does.
 */
export function daysUntil(expiry: string, now: Date = new Date()): number | null {
  const parsed = parseCalendarDate(expiry);
  if (!parsed) return null;

  const expiryMs = Date.UTC(parsed.year, parsed.month - 1, parsed.day);
  const todayMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );

  return Math.round((expiryMs - todayMs) / MS_PER_DAY);
}

export function statusFor(expiry: string, now: Date = new Date()): ExpiryStatus {
  const days = daysUntil(expiry, now);
  if (days === null) return "unknown";
  if (days < 0) return "expired";
  if (days <= shelfPolicy.urgentDays) return "urgent";
  if (days <= shelfPolicy.soonDays) return "soon";
  return "ok";
}

/** The only shape the summary and report need from a product. */
export type ExpiringLine = {
  readonly expiry: string;
  readonly qty: number;
  readonly buy: number;
};

export type ExpirySummary = {
  readonly lines: number;
  readonly units: number;
  readonly expired: number;
  readonly urgent: number;
  readonly soon: number;
  readonly lowStock: number;
  /** Cost value of stock already past its date. */
  readonly expiredValue: number;
  /** Cost value of stock expiring in the next 7 days (today included). */
  readonly atRiskValue: number;
};

/** Symbols for the currencies a shop is likely to pick. Unknown codes print
 * as the code itself, so money never silently wears the wrong symbol. */
const CURRENCY_SYMBOL: Record<string, string> = {
  ZAR: "R",
  USD: "$",
  EUR: "€",
  GBP: "£",
  NGN: "₦",
  KES: "KSh ",
  BWP: "P",
  NAD: "N$",
  AUD: "A$",
  CAD: "C$",
  INR: "₹",
};

/**
 * Money to two decimals without touching the locale (reports must be stable).
 * The currency is the store's own ISO code.
 */
export function formatMoney(
  value: number,
  currency: string = DEFAULT_CURRENCY,
): string {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  const negative = rounded < 0;
  const [whole = "0", cents = "00"] = Math.abs(rounded).toFixed(2).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const code = currency.trim().toUpperCase() || DEFAULT_CURRENCY;
  const symbol = CURRENCY_SYMBOL[code] ?? `${code} `;
  return `${negative ? "-" : ""}${symbol}${grouped}.${cents}`;
}

/** Older name for `formatMoney` with the default currency. */
export function money(
  value: number,
  currency: string = DEFAULT_CURRENCY,
): string {
  return formatMoney(value, currency);
}

export function summarise(
  lines: readonly ExpiringLine[],
  now: Date = new Date(),
): ExpirySummary {
  let units = 0;
  let expired = 0;
  let urgent = 0;
  let soon = 0;
  let lowStock = 0;
  let expiredValue = 0;
  let atRiskValue = 0;

  for (const line of lines) {
    units += line.qty;
    if (isLowStock(line.qty)) lowStock += 1;

    const days = daysUntil(line.expiry, now);
    if (days === null) continue;

    if (days < 0) {
      expired += 1;
      expiredValue += line.buy * line.qty;
      continue;
    }

    if (days <= shelfPolicy.urgentDays) urgent += 1;
    else if (days <= shelfPolicy.soonDays) soon += 1;

    if (days <= shelfPolicy.soonDays) atRiskValue += line.buy * line.qty;
  }

  return {
    lines: lines.length,
    units,
    expired,
    urgent,
    soon,
    lowStock,
    expiredValue,
    atRiskValue,
  };
}

export type ReportLine = ExpiringLine & { readonly name: string; readonly size: string };

/**
 * A deterministic plain-text report the manager can paste into WhatsApp.
 * No clock other than `now`, no locale formatting, no randomness.
 */
export function buildReport(
  lines: readonly ReportLine[],
  now: Date = new Date(),
  storeName = "SEDIBA SPAR EXPRESS",
  currency: string = DEFAULT_CURRENCY,
): string {
  const summary = summarise(lines, now);
  const dated = lines
    .map((line) => ({ line, days: daysUntil(line.expiry, now) }))
    .filter((entry): entry is { line: ReportLine; days: number } => entry.days !== null)
    .sort((a, b) => a.days - b.days || a.line.name.localeCompare(b.line.name));

  const urgent = dated
    .filter((entry) => entry.days <= shelfPolicy.soonDays)
    .slice(0, 8);
  const generated = `${String(now.getUTCFullYear())}-${String(
    now.getUTCMonth() + 1,
  ).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}`;

  const header = [
    `${storeName} - STOCK REPORT`,
    `Generated ${generated} (UTC)`,
    "",
    `LINES: ${String(summary.lines)}   UNITS: ${String(summary.units)}`,
    `EXPIRED: ${String(summary.expired)}   <=${String(
      shelfPolicy.urgentDays,
    )} DAYS: ${String(summary.urgent)}   <=${String(
      shelfPolicy.soonDays,
    )} DAYS: ${String(summary.soon)}   LOW STOCK: ${String(summary.lowStock)}`,
    "",
    "VALUE AT COST",
    `Already expired: ${formatMoney(summary.expiredValue, currency)}`,
    `At risk in ${String(shelfPolicy.soonDays)} days: ${formatMoney(
      summary.atRiskValue,
      currency,
    )}`,
  ];

  const actNow =
    urgent.length === 0
      ? [
          "",
          "ACT NOW",
          `Nothing expires within ${String(shelfPolicy.soonDays)} days.`,
        ]
      : [
          "",
          "ACT NOW",
          ...urgent.map((entry, index) => {
            const when =
              entry.days < 0
                ? `expired ${String(Math.abs(entry.days))}d ago`
                : entry.days === 0
                  ? "expires today"
                  : `${String(entry.days)}d left`;
            const label = entry.line.size
              ? `${entry.line.name} (${entry.line.size})`
              : entry.line.name;
            return `${String(index + 1)}. ${label} x${String(entry.line.qty)} - ${when}`;
          }),
        ];

  const plan = [
    "",
    "MARKDOWN PLAN",
    "- Expired: pull from the shelf, write off, do not sell.",
    `- ${String(shelfPolicy.urgentDays)} days or less: 30% off, front of shelf.`,
    `- ${String(shelfPolicy.urgentDays + 1)} to ${String(
      shelfPolicy.soonDays,
    )} days: 15% off and bundle with a fast mover.`,
    "",
    "Report ends. Verify counts against the shelf before ordering.",
  ];

  return [...header, ...actNow, ...plan].join("\n");
}
