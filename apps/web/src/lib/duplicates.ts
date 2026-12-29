import type { Product, ProductInput } from "../data/types";

/** Shelf lines are capped at this quantity by the rules and the schema. */
const MAX_QTY = 100_000;

function code(value: string): string {
  return value.trim();
}

/**
 * The line that already carries this barcode, or null. A blank barcode never
 * matches, and the line being edited is not a duplicate of itself.
 */
export function findBarcodeDuplicate(
  products: readonly Product[],
  barcode: string,
  exceptId?: string,
): Product | null {
  const wanted = code(barcode);
  if (!wanted) return null;
  return (
    products.find(
      (product) => product.id !== exceptId && code(product.barcode) === wanted,
    ) ?? null
  );
}

/** `2026-12-10` and `2026-12-04` -> `2026-12-04`. Empty loses to a real date. */
function earlierDate(a: string, b: string): string {
  if (!b) return a;
  if (!a) return b;
  return b < a ? b : a;
}

/**
 * A scan of a barcode the shelf already has. The quantity adds up and the
 * older date wins, so the shelf rotation stays honest. Name, size, prices and
 * note stay with the saved line; the user can edit them after the merge.
 */
export function mergeInput(existing: Product, input: ProductInput): ProductInput {
  const qty = Math.max(0, Math.min(MAX_QTY, existing.qty + input.qty));
  return {
    barcode: existing.barcode,
    name: existing.name,
    size: existing.size,
    category: existing.category,
    qty,
    buy: existing.buy,
    sell: existing.sell,
    expiry: earlierDate(existing.expiry, input.expiry),
    note: existing.note,
  };
}
