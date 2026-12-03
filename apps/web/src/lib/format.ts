import { daysUntil } from "@refiner/contract";

export type Tone = "danger" | "warn" | "soon" | "ok" | "muted";

export type ExpiryBadge = { tone: Tone; label: string };

/** The one place a shelf date becomes words, so every screen agrees. */
export function describeExpiry(expiry: string, now: Date): ExpiryBadge {
  const days = daysUntil(expiry, now);
  if (days === null) return { tone: "muted", label: "NO DATE" };
  if (days < 0) return { tone: "danger", label: `EXPIRED ${String(Math.abs(days))}D` };
  if (days === 0) return { tone: "danger", label: "TODAY" };
  if (days <= 2) return { tone: "warn", label: `${String(days)}D LEFT` };
  if (days <= 7) return { tone: "soon", label: `${String(days)}D LEFT` };
  return { tone: "ok", label: `${String(days)}D` };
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
