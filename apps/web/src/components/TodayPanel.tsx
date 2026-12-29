import { useState, type ReactNode } from "react";

import type { MarkdownRecord, Product } from "../data/types";
import type { TodayTask } from "../today/tasks";
import { ShelfSpine } from "./ShelfSpine";

type Props = {
  products: Product[];
  now: Date;
  tasks: TodayTask[];
  doneIds: string[];
  showStrip: boolean;
  canEdit: boolean;
  currency: string;
  markdowns: MarkdownRecord[];
  /** "This shift", the one progress line above the spine. */
  shift: ReactNode;
  /** The "Saved this week" card, built from this week's counts and markdowns. */
  saved: ReactNode;
  onTick: (task: TodayTask) => void;
  onAct: (task: TodayTask) => void;
  onSeeAll: () => void;
  onCount: (product: Product) => void;
  lesson: ReactNode;
  tip: ReactNode;
};

/**
 * The home screen: one progress line for the shift, then the spine. The spine
 * is the shop's day at a glance, and the ledger under it is the list: pick a
 * column to see one day, or leave it alone to see every line in date order.
 */
export function TodayPanel({
  products,
  now,
  tasks,
  doneIds,
  showStrip,
  canEdit,
  currency,
  markdowns,
  shift,
  saved,
  onTick,
  onAct,
  onSeeAll,
  onCount,
  lesson,
  tip,
}: Props) {
  const [pick, setPick] = useState<number | null>(null);

  return (
    <div className="stack">
      {shift}

      <ShelfSpine
        products={products}
        now={now}
        tasks={tasks}
        doneIds={doneIds}
        showStrip={showStrip}
        canEdit={canEdit}
        currency={currency}
        markdowns={markdowns}
        pick={pick}
        onPick={setPick}
        onTick={onTick}
        onAct={onAct}
        onCount={onCount}
        onSeeAll={onSeeAll}
      />

      {saved}
      {lesson}
      {tip}
    </div>
  );
}
