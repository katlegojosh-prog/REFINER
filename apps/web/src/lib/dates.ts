/**
 * The date chips. A shop worker picks a day with one thumb, or says plainly
 * that the date is not known. No placeholder date is ever stored: "Not sure"
 * is an empty expiry, and the row shows a grey "Date missing" tag.
 */

export type DateChoice = {
  id: string;
  label: string;
  /** Days from today, or null for "Not sure". */
  days: number | null;
};

export const DATE_CHOICES: readonly DateChoice[] = [
  { id: "today", label: "Today", days: 0 },
  { id: "3", label: "+3 days", days: 3 },
  { id: "7", label: "+7 days", days: 7 },
  { id: "14", label: "+14 days", days: 14 },
  { id: "30", label: "+30 days", days: 30 },
  { id: "unsure", label: "Not sure", days: null },
];

/** `YYYY-MM-DD` for the UTC calendar day of `now`, like the rest of the app. */
export function isoDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** The `YYYY-MM-DD` that is `days` after `now`. Never a local-time guess. */
export function dateFromChip(days: number, now: Date): string {
  const base = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days),
  );
  return isoDay(base);
}

/** The chip value the saved date matches, or null when no chip fits. */
export function chipFor(expiry: string, now: Date): string | null {
  if (expiry.trim() === "") return "unsure";
  for (const choice of DATE_CHOICES) {
    if (choice.days === null) continue;
    if (dateFromChip(choice.days, now) === expiry) return choice.id;
  }
  return null;
}

/** The same value a chip writes: a real date, or an empty "not known". */
export function expiryForChip(id: string, now: Date): string {
  const choice = DATE_CHOICES.find((entry) => entry.id === id);
  if (!choice || choice.days === null) return "";
  return dateFromChip(choice.days, now);
}

/** True when the line has no date yet. Such a line never shows red. */
export function isDateMissing(expiry: string): boolean {
  return expiry.trim() === "";
}
