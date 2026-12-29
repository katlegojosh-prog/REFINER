/**
 * The shop's shelf policy.
 *
 * One object, read by the summary, the report, the badge, the filters and the
 * labels. "2 days" and "7 days" mean the same thing everywhere because they are
 * written down here and nowhere else.
 */
export type ShelfPolicy = {
  /** Days left, today included, that count as urgent. */
  urgentDays: number;
  /** Days left, today included, that count as the attention window. */
  soonDays: number;
  /** A quantity at or below this is low stock. */
  lowStockUnits: number;
};

export const DEFAULT_SHELF_POLICY: ShelfPolicy = {
  urgentDays: 2,
  soonDays: 7,
  lowStockUnits: 2,
};

export const shelfPolicy: ShelfPolicy = { ...DEFAULT_SHELF_POLICY };

/**
 * The shop edits these numbers on the Settings screen. Every reader — the
 * summary, the badge, the filters, the report, the CSV — reads this object at
 * call time, so one write changes the whole app and nothing keeps a copy.
 */
export function setShelfPolicy(next: Partial<ShelfPolicy>): ShelfPolicy {
  const whole = (value: number, fallback: number): number =>
    Number.isFinite(value) ? Math.max(0, Math.round(value)) : fallback;

  shelfPolicy.urgentDays = whole(
    next.urgentDays ?? shelfPolicy.urgentDays,
    DEFAULT_SHELF_POLICY.urgentDays,
  );
  // The attention window can never start before the urgent window.
  shelfPolicy.soonDays = Math.max(
    shelfPolicy.urgentDays,
    whole(next.soonDays ?? shelfPolicy.soonDays, DEFAULT_SHELF_POLICY.soonDays),
  );
  shelfPolicy.lowStockUnits = whole(
    next.lowStockUnits ?? shelfPolicy.lowStockUnits,
    DEFAULT_SHELF_POLICY.lowStockUnits,
  );
  return shelfPolicy;
}

/** Back to the defaults. Tests call this so the policy cannot leak between them. */
export function resetShelfPolicy(): ShelfPolicy {
  return setShelfPolicy(DEFAULT_SHELF_POLICY);
}

export function isLowStock(
  qty: number,
  policy: ShelfPolicy = shelfPolicy,
): boolean {
  return qty <= policy.lowStockUnits;
}

/** Today up to the end of the soon window. Expired lines are not included. */
export function isInAttentionWindow(
  days: number,
  policy: ShelfPolicy = shelfPolicy,
): boolean {
  return days >= 0 && days <= policy.soonDays;
}
