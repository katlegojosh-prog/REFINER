/**
 * What a person types into the add form.
 *
 * Separate from the stored schema because it has no envelope: the store owns
 * the path, the clock owns timestamps, the contract owns the generation, and
 * the person owns only these fields.
 */
export type ProductInput = {
  barcode: string;
  name: string;
  size: string;
  /** The shop's own product family, from its Lists in Settings. */
  category: string;
  qty: number;
  buy: number;
  sell: number;
  expiry: string;
  note: string;
  /** Optional photo for the line, stored as a data URL or image URL. Null clears it. */
  photo?: string | null | undefined;
};

export const EMPTY_PRODUCT_INPUT: ProductInput = {
  barcode: "",
  name: "",
  size: "",
  category: "",
  qty: 1,
  buy: 0,
  sell: 0,
  expiry: "",
  note: "",
};

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  // NaN has no meaningful direction, so it becomes the floor. An infinity
  // clamps to the matching bound instead, which keeps an accidental `1/0`
  // from silently becoming a free product.
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Trim, clamp and round in one place. Doing this in the form would drift
 * between the form and the writer; doing it here means the document the store
 * writes is always schema-valid, and `firestore.rules` sees exactly the values
 * the staff member saw.
 */
export function normaliseProductInput(input: ProductInput): ProductInput {
  return {
    barcode: input.barcode.trim().slice(0, 64),
    name: input.name.trim().slice(0, 120),
    size: input.size.trim().slice(0, 40),
    // A caller from before the field existed still writes a valid document.
    category: (input.category ?? "").trim().slice(0, 40),
    qty: Math.trunc(clamp(input.qty, 0, 100_000)),
    buy: round2(clamp(input.buy, 0, 1_000_000)),
    sell: round2(clamp(input.sell, 0, 1_000_000)),
    expiry: input.expiry.trim(),
    note: input.note.trim().slice(0, 500),
    ...(input.photo === undefined
      ? {}
      : input.photo === null
        ? { photo: null }
        : input.photo.trim()
          ? { photo: input.photo.trim().slice(0, 2_000_000) }
          : { photo: null }),
  };
}

/**
 * A scan is only useful if it looks like a barcode: 6–14 digits, or a short
 * alphanumeric code container formats use. Anything else is camera noise and
 * must not land in the field.
 */
export function isPlausibleBarcode(code: string): boolean {
  const trimmed = code.trim();
  if (/^\d{6,14}$/.test(trimmed)) return true;
  return /^[A-Za-z0-9._-]{4,32}$/.test(trimmed);
}
