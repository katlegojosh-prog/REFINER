/**
 * The planogram rules.
 *
 * A shop has eight fridges. Each fridge is drawn as one row per product size,
 * the smallest at the top, and each row holds up to eight product lines, read
 * from the left. These rules are pure: the panel and the data layer both use
 * them, so a stored plan can never hold a row 9 or nine facings.
 */

export const FRIDGE_COUNT = 8;
export const ROW_COUNT = 6;
export const POSITION_COUNT = 8;
export const MAX_FACINGS = 8;

/** The rows of a fridge, top to bottom. */
export const SIZE_ROWS = ["300 ml", "440 ml", "1 L", "1.5 L", "2 L", "2.25 L"];

export function sizeLabel(row: number): string {
  return SIZE_ROWS[row - 1] ?? "";
}

/** One product line in one cell. The name and size are copied on purpose: the
 * cell still reads right after the stock line is deleted. */
export type PlanSlot = {
  /** The size row, 1 (300 ml) to 6 (2.25 L). */
  row: number;
  /** The place in the row, 1 to 8, read from the left. */
  position: number;
  productId: string;
  name: string;
  size: string;
  /** How many facings the line takes, 1 to 8. */
  facings: number;
  /** How many units stand behind one facing. */
  unitsPerFacing: number;
};

export type PlanFridge = {
  id: number;
  name: string;
  slots: PlanSlot[];
};

export type Planogram = { fridges: PlanFridge[] };

/** The colour family of a product, guessed from its name. */
export type Category =
  | "drinks"
  | "dairy"
  | "bakery"
  | "produce"
  | "household"
  | "other";

const CATEGORY_WORDS: { category: Category; words: string[] }[] = [
  {
    category: "drinks",
    words: ["coke", "cola", "fanta", "sprite", "pepsi", "juice", "water", "drink", "soda", "tonic", "energade", "powerade"],
  },
  {
    category: "dairy",
    words: ["milk", "cream", "yoghurt", "yogurt", "cheese", "butter", "amasi"],
  },
  {
    category: "bakery",
    words: ["bread", "roll", "bun", "rusk", "cake", "muffin", "vetkoek"],
  },
  {
    category: "household",
    words: ["soap", "dish", "wash", "clean", "bleach", "wood", "filler", "paint", "tissue", "candle", "matches"],
  },
  {
    category: "produce",
    words: ["apple", "banana", "orange", "tomato", "potato", "onion", "carrot", "lettuce", "spinach", "fruit", "veg"],
  },
];

export function categoryOf(name: string): Category {
  const lower = name.toLowerCase();
  for (const entry of CATEGORY_WORDS) {
    if (entry.words.some((word) => lower.includes(word))) return entry.category;
  }
  return "other";
}

/**
 * The tint class for a saved category name, e.g. "Dairy" -> `dairy`. A value
 * the shop made up gets the neutral tint.
 */
export function categoryClass(label: string): Category {
  const lower = label.trim().toLowerCase();
  const families: Record<string, Category> = {
    drink: "drinks",
    drinks: "drinks",
    dairy: "dairy",
    bakery: "bakery",
    produce: "produce",
    household: "household",
    other: "other",
  };
  return families[lower] ?? "other";
}

export function defaultFridgeName(id: number): string {
  return `Fridge ${String(id)}`;
}

export function emptyPlanogram(): Planogram {
  return {
    fridges: Array.from({ length: FRIDGE_COUNT }, (_, index) => ({
      id: index + 1,
      name: defaultFridgeName(index + 1),
      slots: [],
    })),
  };
}

function whole(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) ? value : fallback;
}

export function clampFacings(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_FACINGS, Math.max(1, Math.floor(value)));
}

export function clampUnits(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(999, Math.max(1, Math.floor(value)));
}

function cleanSlot(raw: unknown): PlanSlot | null {
  if (typeof raw !== "object" || raw === null) return null;
  const slot = raw as Partial<PlanSlot> & { shelf?: unknown };
  // Plans saved before the size rows carried `shelf`; read that too so an old
  // demo plan does not lose its lines.
  const row = whole(slot.row ?? slot.shelf, 0);
  const position = whole(slot.position, 0);
  const name = typeof slot.name === "string" ? slot.name.trim().slice(0, 120) : "";
  if (row < 1 || row > ROW_COUNT) return null;
  if (position < 1 || position > POSITION_COUNT) return null;
  if (name.length === 0) return null;

  return {
    row,
    position,
    productId: typeof slot.productId === "string" ? slot.productId : "",
    name,
    size: typeof slot.size === "string" ? slot.size.trim().slice(0, 40) : "",
    facings: clampFacings(slot.facings ?? 1),
    unitsPerFacing: clampUnits(slot.unitsPerFacing ?? 1),
  };
}

/**
 * Read a stored plan without trusting it: eight fridges, six size rows, eight
 * cells a row, and nothing outside those numbers survives.
 */
export function normalisePlan(raw: unknown): Planogram {
  const source = (raw ?? {}) as { fridges?: unknown };
  const stored = Array.isArray(source.fridges) ? source.fridges : [];

  const fridges = Array.from({ length: FRIDGE_COUNT }, (_, index) => {
    const id = index + 1;
    const found = stored.find(
      (entry) => typeof entry === "object" && entry !== null && (entry as { id?: unknown }).id === id,
    ) as Partial<PlanFridge> | undefined;

    const name =
      typeof found?.name === "string" && found.name.trim().length > 0
        ? found.name.trim().slice(0, 40)
        : defaultFridgeName(id);

    const seen = new Map<string, PlanSlot>();
    for (const rawSlot of Array.isArray(found?.slots) ? found.slots : []) {
      const slot = cleanSlot(rawSlot);
      if (slot) seen.set(`${String(slot.row)}:${String(slot.position)}`, slot);
    }

    return {
      id,
      name,
      slots: [...seen.values()].sort(
        (a, b) => a.row - b.row || a.position - b.position,
      ),
    };
  });

  return { fridges };
}

export function slotAt(
  fridge: PlanFridge,
  row: number,
  position: number,
): PlanSlot | undefined {
  return fridge.slots.find(
    (entry) => entry.row === row && entry.position === position,
  );
}

/** The lines of one size row, left to right. */
export function slotsInRow(fridge: PlanFridge, row: number): PlanSlot[] {
  return fridge.slots.filter((entry) => entry.row === row);
}

/** The first free cell in a row, or 0 when the row is full. */
export function nextPosition(fridge: PlanFridge, row: number): number {
  for (let position = 1; position <= POSITION_COUNT; position += 1) {
    if (!slotAt(fridge, row, position)) return position;
  }
  return 0;
}

/** Put one product in one cell, on top of whatever was there. */
export function setSlot(plan: Planogram, fridgeId: number, slot: PlanSlot): Planogram {
  const clean = cleanSlot(slot);
  if (!clean) return plan;
  return {
    fridges: plan.fridges.map((fridge) =>
      fridge.id === fridgeId
        ? {
            ...fridge,
            slots: [
              ...fridge.slots.filter(
                (entry) =>
                  entry.row !== clean.row || entry.position !== clean.position,
              ),
              clean,
            ].sort((a, b) => a.row - b.row || a.position - b.position),
          }
        : fridge,
    ),
  };
}

/** Empty one cell. The other lines do not move. */
export function clearSlot(
  plan: Planogram,
  fridgeId: number,
  row: number,
  position: number,
): Planogram {
  return {
    fridges: plan.fridges.map((fridge) =>
      fridge.id === fridgeId
        ? {
            ...fridge,
            slots: fridge.slots.filter(
              (entry) => entry.row !== row || entry.position !== position,
            ),
          }
        : fridge,
    ),
  };
}

export function renameFridge(
  plan: Planogram,
  fridgeId: number,
  name: string,
): Planogram {
  const clean = name.trim().slice(0, 40);
  return {
    fridges: plan.fridges.map((fridge) =>
      fridge.id === fridgeId
        ? { ...fridge, name: clean.length > 0 ? clean : defaultFridgeName(fridge.id) }
        : fridge,
    ),
  };
}

/** Total facings in one size row, the number under the row. */
export function rowFacings(fridge: PlanFridge, row: number): number {
  return slotsInRow(fridge, row).reduce((sum, slot) => sum + slot.facings, 0);
}

/** How many product lines this fridge holds for one size, the overview cell. */
export function lineCount(fridge: PlanFridge, row: number): number {
  return slotsInRow(fridge, row).length;
}
