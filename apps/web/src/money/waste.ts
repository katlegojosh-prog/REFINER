import type { Product, WasteReason, WasteRecord } from "../data/types";

export type WasteReasonOption = {
  id: WasteReason;
  label: string;
  /** Only "Other" has to say something more. */
  needsNote: boolean;
};

/**
 * The five reasons are a closed list, the same list as the `reason` check in
 * `supabase/schema.sql`. One word each, because a person with a dripping bag in
 * one hand should not have to read a paragraph to pick one.
 */
export const WASTE_REASONS: readonly WasteReasonOption[] = [
  { id: "expired", label: "Expired", needsNote: false },
  { id: "damaged", label: "Damaged", needsNote: false },
  { id: "stolen", label: "Stolen or short", needsNote: false },
  { id: "scan", label: "Scanning error", needsNote: false },
  { id: "other", label: "Other", needsNote: true },
];

export function reasonLabel(reason: WasteReason): string {
  return WASTE_REASONS.find((entry) => entry.id === reason)?.label ?? reason;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export type WasteValue = {
  /** Unit price that was used. */
  unit: number;
  /** Unit price times quantity, to two places. */
  value: number;
  /** "cost" when the line had a cost price, "sell" when it did not. */
  basis: "cost" | "sell";
};

/**
 * What the pulled stock cost the shop.
 *
 * The cost price is the true loss. A line with no cost price (a gift, a line
 * typed in a hurry) still cost something to replace, so the sell price stands
 * in, and the sheet says "at sell price" so nobody reads it as profit.
 */
export function wasteValue(product: Product, quantity: number): WasteValue {
  const basis: "cost" | "sell" = product.buy > 0 ? "cost" : "sell";
  const unit = basis === "cost" ? product.buy : product.sell;
  return { unit, value: round2(unit * quantity), basis };
}

export type NewWaste = Omit<WasteRecord, "id">;

type BuildArgs = {
  storeId: string;
  product: Product;
  quantity: number;
  reason: WasteReason;
  note?: string;
  user: string;
  now: Date;
};

/**
 * Builds the record. Throws on input that the table would refuse, so a bad
 * write-off fails on the screen that asked for it, not halfway to the server.
 */
export function buildWasteRecord({
  storeId,
  product,
  quantity,
  reason,
  note = "",
  user,
  now,
}: BuildArgs): NewWaste {
  const option = WASTE_REASONS.find((entry) => entry.id === reason);
  if (!option) throw new Error("Pick a reason for the write-off.");

  const cleanQuantity = Math.floor(quantity);
  if (!Number.isFinite(cleanQuantity) || cleanQuantity < 1) {
    throw new Error("Pull at least one.");
  }
  if (cleanQuantity > product.qty) {
    throw new Error("You cannot pull more than the line holds.");
  }

  const cleanNote = note.trim().slice(0, 200);
  if (option.needsNote && cleanNote.length === 0) {
    throw new Error("Say what happened for Other.");
  }

  const { value, basis } = wasteValue(product, cleanQuantity);

  return {
    storeId,
    productId: product.id,
    name: product.name,
    quantity: cleanQuantity,
    reason,
    note: cleanNote,
    costValue: value,
    basis,
    createdAt: now.toISOString(),
    createdBy: user,
  };
}

/* --------------------------------------------------------- the waste report */

export type ReasonTotal = {
  reason: WasteReason;
  label: string;
  count: number;
  total: number;
};

export type WasteReport = {
  /** Monday 00:00 of the current week, in UTC. */
  weekStart: Date;
  total: number;
  count: number;
  /** Biggest money first, so the reason that hurts most is at the top. */
  byReason: ReasonTotal[];
  /** The last ten write-offs, newest first. */
  recent: WasteRecord[];
};

/** Monday 00:00 UTC of the week that holds `now`. */
export function startOfWeek(now: Date): Date {
  const day = now.getUTCDay(); // 0 = Sunday
  const back = day === 0 ? 6 : day - 1;
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  start.setUTCDate(start.getUTCDate() - back);
  return start;
}

/**
 * This week's waste, and the split behind it.
 *
 * Weeks start on Monday and are counted in UTC, like the rest of the app, so
 * two people in the same shop see the same figure.
 */
export function wasteReport(
  records: readonly WasteRecord[],
  now: Date,
  limit = 10,
): WasteReport {
  const weekStart = startOfWeek(now);
  const from = weekStart.getTime();
  const thisWeek = records.filter((record) => {
    const at = Date.parse(record.createdAt);
    return Number.isFinite(at) && at >= from;
  });

  const byReason: ReasonTotal[] = [];
  for (const option of WASTE_REASONS) {
    const matching = thisWeek.filter((record) => record.reason === option.id);
    if (matching.length === 0) continue;
    byReason.push({
      reason: option.id,
      label: option.label,
      count: matching.length,
      total: round2(matching.reduce((sum, record) => sum + record.costValue, 0)),
    });
  }
  byReason.sort((a, b) => b.total - a.total || b.count - a.count);

  const recent = records
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);

  return {
    weekStart,
    total: round2(thisWeek.reduce((sum, record) => sum + record.costValue, 0)),
    count: thisWeek.length,
    byReason,
    recent,
  };
}
