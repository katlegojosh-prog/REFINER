import { shortDate } from "../lib/format";
import { personLine } from "../lib/person";
import {
  ROW_COUNT,
  emptyPlanogram,
  sizeLabel,
  type Planogram,
} from "./plan";

/**
 * The shelf check: a walk through every fridge, one cell at a time, with a
 * mark and a name. The record lives on this phone; no service is added.
 */

/** The walk covers the first four places in each row, P1 to P4. */
export const CHECK_POSITIONS = 4;

export type CheckMark = "full" | "gap" | "wrong";

/** The fixed choices for a wrong place. */
export const WRONG_REASONS = [
  "Wrong product",
  "Empty space",
  "Not faced",
] as const;

export type WrongReason = (typeof WRONG_REASONS)[number];

export type CheckCell = {
  key: string;
  fridgeId: number;
  fridgeName: string;
  row: number;
  position: number;
  /** The planned product name, or null when the plan has no product. */
  productName: string | null;
};

export type CellMark = { mark: CheckMark; note?: WrongReason };

export type FridgeCheckCount = {
  fridgeId: number;
  fridgeName: string;
  full: number;
  gap: number;
  wrong: number;
};

export type ShelfCheckRecord = {
  id: string;
  /** When the check was saved. */
  at: string;
  /** The person's saved name, or "" when it was skipped. */
  by: string;
  /** The sign-in label, shown in small grey text after the name. */
  login: string;
  /** Whole minutes from start to save. */
  minutes: number;
  counts: FridgeCheckCount[];
};

export function cellKey(fridgeId: number, row: number, position: number): string {
  return `${String(fridgeId)}:${String(row)}:${String(position)}`;
}

/** Every cell the walk visits, fridge by fridge, row by row, P1 to P4. */
export function buildWalk(plan: Planogram | null): CheckCell[] {
  const source = plan ?? emptyPlanogram();
  const cells: CheckCell[] = [];
  for (const fridge of source.fridges) {
    for (let row = 1; row <= ROW_COUNT; row += 1) {
      for (let position = 1; position <= CHECK_POSITIONS; position += 1) {
        const slot = fridge.slots.find(
          (entry) => entry.row === row && entry.position === position,
        );
        cells.push({
          key: cellKey(fridge.id, row, position),
          fridgeId: fridge.id,
          fridgeName: fridge.name,
          row,
          position,
          productName: slot?.name ?? null,
        });
      }
    }
  }
  return cells;
}

/** Row label for the walk: the size the shelf is set out in. */
export function rowLabel(row: number): string {
  return sizeLabel(row);
}

/** One count line per fridge, in fridge order. Skipped cells add nothing. */
export function summarise(
  walk: readonly CheckCell[],
  marks: Readonly<Record<string, CellMark>>,
): FridgeCheckCount[] {
  const counts: FridgeCheckCount[] = [];
  const byFridge = new Map<number, FridgeCheckCount>();

  for (const cell of walk) {
    if (!byFridge.has(cell.fridgeId)) {
      const entry: FridgeCheckCount = {
        fridgeId: cell.fridgeId,
        fridgeName: cell.fridgeName,
        full: 0,
        gap: 0,
        wrong: 0,
      };
      byFridge.set(cell.fridgeId, entry);
      counts.push(entry);
    }
    const entry = byFridge.get(cell.fridgeId);
    const mark = marks[cell.key];
    if (!entry || !mark) continue;
    if (mark.mark === "full") entry.full += 1;
    else if (mark.mark === "gap") entry.gap += 1;
    else entry.wrong += 1;
  }

  return counts;
}

export function totalOf(
  counts: readonly FridgeCheckCount[],
  field: "full" | "gap" | "wrong",
): number {
  return counts.reduce((sum, entry) => sum + entry[field], 0);
}

/** Whole minutes between two moments, never below zero. */
export function minutesBetween(start: Date, end: Date): number {
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 60_000));
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `check_${String(Date.now())}_${Math.random().toString(16).slice(2)}`;
}

export function buildCheckRecord({
  by,
  login,
  startedAt,
  endedAt,
  counts,
}: {
  by: string;
  login: string;
  startedAt: Date;
  endedAt: Date;
  counts: readonly FridgeCheckCount[];
}): ShelfCheckRecord {
  return {
    id: newId(),
    at: endedAt.toISOString(),
    by: by.trim().slice(0, 40),
    login: login.trim(),
    minutes: minutesBetween(startedAt, endedAt),
    counts: counts.map((entry) => ({ ...entry })),
  };
}

/* ------------------------------------------------------------ the phone */

const MAX_CHECKS = 10;

function storeKey(storeId: string): string {
  return `merchant.shelfcheck.${storeId}`;
}

function readAll(storeId: string): ShelfCheckRecord[] {
  try {
    const raw = window.localStorage.getItem(storeKey(storeId));
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is Partial<ShelfCheckRecord> => {
        if (typeof entry !== "object" || entry === null) return false;
        const record = entry as Partial<ShelfCheckRecord>;
        return (
          typeof record.at === "string" &&
          typeof record.by === "string" &&
          typeof record.minutes === "number" &&
          Array.isArray(record.counts)
        );
      })
      .map((record) => ({
        ...record,
        // A check saved before names were asked keeps its sign-in label only.
        login: typeof record.login === "string" ? record.login : "",
      })) as ShelfCheckRecord[];
  } catch {
    return [];
  }
}

/** The last ten checks, newest first. */
export function loadChecks(storeId: string): ShelfCheckRecord[] {
  return readAll(storeId).slice(0, MAX_CHECKS);
}

/** Save one check on this phone and return the new list. */
export function saveCheck(
  storeId: string,
  record: ShelfCheckRecord,
): ShelfCheckRecord[] {
  const next = [record, ...readAll(storeId)].slice(0, MAX_CHECKS);
  try {
    window.localStorage.setItem(storeKey(storeId), JSON.stringify(next));
  } catch {
    // A blocked store keeps the screen honest: the list is still returned.
  }
  return next;
}

/* --------------------------------------------------------------- words */

/** "11 Dec 21:40" from an ISO time, in UTC like the rest of the app. */
export function shortDateTime(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso.slice(0, 16);
  const hh = String(at.getUTCHours()).padStart(2, "0");
  const mm = String(at.getUTCMinutes()).padStart(2, "0");
  return `${shortDate(at.toISOString().slice(0, 10))} ${hh}:${mm}`;
}

/** "Last check: 11 Dec 21:40, by Katlego, 4 min, 3 gaps." */
export function checkLine(record: ShelfCheckRecord): string {
  const gaps = totalOf(record.counts, "gap");
  return `Last check: ${shortDateTime(record.at)}, by ${personLine(
    record.by,
    record.login,
  )}, ${String(record.minutes)} min, ${String(gaps)} ${
    gaps === 1 ? "gap" : "gaps"
  }.`;
}
