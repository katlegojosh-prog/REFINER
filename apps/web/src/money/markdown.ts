/** The two buttons on the sheet. */
export const MARKDOWN_STEPS = [25, 50] as const;

export type MarkdownStep = (typeof MARKDOWN_STEPS)[number];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * What the line would sell for at `percent` off.
 *
 * Rounded to cents so the shelf tag and the till agree; never below one cent,
 * because a free line is a write-off, not a markdown.
 */
export function suggestedPrice(sell: number, percent: number): number {
  const cut = Math.min(Math.max(percent, 0), 95);
  return Math.max(0.01, round2(sell * (1 - cut / 100)));
}

/** True when the new price is below what the line cost. */
export function belowCost(newSell: number, buy: number): boolean {
  return buy > 0 && newSell < buy;
}

/**
 * The words on the sheet. Plain, and it says what happens rather than what is
 * wrong: the person may still go ahead.
 */
export function belowCostWarning(newSell: number, buy: number): string | null {
  if (!belowCost(newSell, buy)) return null;
  return "At this price you lose money on every one. You can still go ahead.";
}

/** Reads a typed price. Empty or odd input is null, not zero. */
export function parsePrice(input: string): number | null {
  const cleaned = input.replace(/[^\d.,-]/g, "").replace(",", ".").trim();
  if (cleaned.length === 0) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return round2(value);
}

/** A marked-down line keeps its expiry, so the colour still warns. */
export function isMarkedDown(
  markdowns: readonly { productId: string }[],
  productId: string,
): boolean {
  return markdowns.some((entry) => entry.productId === productId);
}
