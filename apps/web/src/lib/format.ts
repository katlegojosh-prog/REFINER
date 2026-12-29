import { formatMoney as formatMoneyIn } from "@refiner/contract";

/**
 * The store's own money. Everything the UI shows as money goes through here,
 * so a store that trades in dollars never sees a rand sign.
 */
export function formatMoney(value: number, currency: string): string {
  return formatMoneyIn(value, currency);
}

/** `2026-12-08` -> `8 Dec`. Locale-free so the table stays aligned. */
export function shortDate(isoDay: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (!match) return isoDay;
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const month = Number(match[2] ?? 1) - 1;
  return `${String(Number(match[3]))} ${months[month] ?? "?"}`;
}
