import { useMemo, useState } from "react";

import type { Planogram } from "../planogram/plan";
import {
  WRONG_REASONS,
  buildCheckRecord,
  buildWalk,
  rowLabel,
  saveCheck,
  summarise,
  totalOf,
  type CellMark,
  type FridgeCheckCount,
  type ShelfCheckRecord,
  type WrongReason,
} from "../planogram/shelfCheck";
import { Sheet } from "./Sheet";

type Props = {
  plan: Planogram | null;
  storeId: string;
  /** The saved person name, or "" when it was skipped. */
  userName: string;
  /** The sign-in label, shown after the name. */
  userLogin: string;
  onSaved: (list: ShelfCheckRecord[]) => void;
  onClose: () => void;
};

/**
 * The walking list: one fridge at a time, one cell at a time. A tap marks the
 * cell and moves on. The end is a plain count per fridge and one Save button.
 * The record carries the name, so a tick can never stand alone.
 */
export function ShelfCheckSheet({
  plan,
  storeId,
  userName,
  userLogin,
  onSaved,
  onClose,
}: Props) {
  const walk = useMemo(() => buildWalk(plan), [plan]);
  const [index, setIndex] = useState(0);
  const [marks, setMarks] = useState<Record<string, CellMark>>({});
  const [wrongOpen, setWrongOpen] = useState(false);
  const [counts, setCounts] = useState<FridgeCheckCount[] | null>(null);
  const [startedAt] = useState(() => new Date());

  const cell = walk[Math.min(index, walk.length - 1)];
  const fridgeCells = useMemo(
    () => walk.filter((entry) => entry.fridgeId === cell?.fridgeId),
    [walk, cell?.fridgeId],
  );

  function advance(next: Record<string, CellMark>) {
    setMarks(next);
    setWrongOpen(false);
    if (index + 1 >= walk.length) {
      setCounts(summarise(walk, next));
    } else {
      setIndex(index + 1);
    }
  }

  function mark(kind: "full" | "gap" | "wrong", note?: WrongReason) {
    if (!cell) return;
    const entry: CellMark = note ? { mark: kind, note } : { mark: kind };
    advance({ ...marks, [cell.key]: entry });
  }

  function skip() {
    advance(marks);
  }

  function save() {
    if (!counts) return;
    const record = buildCheckRecord({
      by: userName,
      login: userLogin,
      startedAt,
      endedAt: new Date(),
      counts,
    });
    onSaved(saveCheck(storeId, record));
    onClose();
  }

  if (counts) {
    return (
      <Sheet title="Shelf check" subtitle="Summary" onClose={onClose}>
        <div className="sheet__body">
          <p className="note">
            One count per fridge. Skipped cells are not marked.
          </p>

          <ul className="checksum">
            {counts.map((entry) => (
              <li key={entry.fridgeId}>
                <b>{entry.fridgeName}</b>
                <span>
                  {String(entry.full)} full · {String(entry.gap)} gap ·{" "}
                  {String(entry.wrong)} wrong
                </span>
              </li>
            ))}
          </ul>

          <p className="note">
            {String(totalOf(counts, "full"))} full ·{" "}
            {String(totalOf(counts, "gap"))} gap ·{" "}
            {String(totalOf(counts, "wrong"))} wrong in all.
          </p>

          <button type="button" className="btn btn--primary" onClick={save}>
            Save check
          </button>
        </div>
      </Sheet>
    );
  }

  if (!cell) return null;

  const inFridge = fridgeCells.findIndex((entry) => entry.key === cell.key) + 1;

  return (
    <Sheet
      title="Shelf check"
      subtitle={`${cell.fridgeName} · Fridge ${String(cell.fridgeId)} of 8`}
      onClose={onClose}
    >
      <div className="sheet__body">
        <div className="checkmap" aria-hidden="true">
          {fridgeCells.map((entry) => {
            const mark = marks[entry.key]?.mark;
            const state = mark ? ` is-${mark}` : "";
            const now = entry.key === cell.key ? " is-now" : "";
            return (
              <span
                key={entry.key}
                className={`checkmap__cell${state}${now}`}
              />
            );
          })}
        </div>

        <p className="check-walk__where">
          Cell {String(inFridge)} of {String(fridgeCells.length)}
        </p>

        <div className="check-cell">
          <p className="check-cell__row">
            {rowLabel(cell.row)} · P{String(cell.position)}
          </p>
          <p
            className={
              cell.productName ? "check-cell__name" : "check-cell__name is-empty"
            }
          >
            {cell.productName ?? "Empty"}
          </p>
        </div>

        {wrongOpen ? (
          <div className="check-actions">
            <p className="check-actions__ask">Why is it wrong?</p>
            {WRONG_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                className="check-btn check-btn--wrong"
                onClick={() => mark("wrong", reason)}
              >
                {reason}
              </button>
            ))}
            <button
              type="button"
              className="link"
              onClick={() => setWrongOpen(false)}
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="check-actions">
            <button
              type="button"
              className="check-btn check-btn--full"
              onClick={() => mark("full")}
            >
              Full
            </button>
            <button
              type="button"
              className="check-btn check-btn--gap"
              onClick={() => mark("gap")}
            >
              Gap
            </button>
            <button
              type="button"
              className="check-btn check-btn--wrong"
              onClick={() => setWrongOpen(true)}
            >
              Wrong place
            </button>
          </div>
        )}

        <button type="button" className="link check-skip" onClick={skip}>
          Skip
        </button>
      </div>
    </Sheet>
  );
}
