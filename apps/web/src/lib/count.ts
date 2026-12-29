/**
 * The shelf count in the quick-change panel. Whole units only, and the two
 * ends are hard stops: a shelf cannot go below empty or above 999.
 */

export const MAX_UNITS = 999;

/** A typed count, or zero. Whole numbers only, kept between 0 and 999. */
export function countFromText(text: string): number {
  const value = Number(text);
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_UNITS, Math.max(0, Math.floor(value)));
}

/** One tap on minus or plus. Minus stops at 0, plus stops at 999. */
export function stepCount(current: number, delta: number): number {
  return Math.min(MAX_UNITS, Math.max(0, Math.floor(current) + delta));
}
