import type { MarkdownRecord, Product } from "../data/types";
import { dateRule } from "../lib/rules";
import {
  buildSpine,
  ledgerGroups,
  lineCount,
  spineFigures,
  type SpineDay,
} from "../today/spine";
import type { TodayTask } from "../today/tasks";
import { FreshnessBar } from "./FreshnessStrip";
import { ProductRow } from "./ProductRow";

/**
 * The shelf spine: the shop's day in one block.
 *
 * One column for each of the next fourteen days, as tall as the number of
 * lines that fall on it and coloured by the same date rule a row uses. Pick a
 * column and the ledger under it lists that day. Pick nothing and the ledger
 * lists every line under a sticky day marker.
 */

type Props = {
  products: Product[];
  now: Date;
  tasks: TodayTask[];
  doneIds: string[];
  showStrip: boolean;
  canEdit: boolean;
  currency: string;
  markdowns: MarkdownRecord[];
  /** The picked day, as days from today, or null for every day. */
  pick: number | null;
  onPick: (offset: number | null) => void;
  onTick: (task: TodayTask) => void;
  onAct: (task: TodayTask) => void;
  onCount: (product: Product) => void;
  onSeeAll: () => void;
};

const LABELS = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
];

function weekdayOf(day: SpineDay): string {
  const index = new Date(`${day.date}T00:00:00.000Z`).getUTCDay();
  return LABELS[index] ?? "";
}

/** The job a line has today: the first one wins, so an expired line says Pull. */
function taskMap(tasks: readonly TodayTask[]): Map<string, TodayTask> {
  const map = new Map<string, TodayTask>();
  for (const task of tasks) {
    if (!map.has(task.productId)) map.set(task.productId, task);
  }
  return map;
}

export function ShelfSpine({
  products,
  now,
  tasks,
  doneIds,
  showStrip,
  canEdit,
  currency,
  markdowns,
  pick,
  onPick,
  onTick,
  onAct,
  onCount,
  onSeeAll,
}: Props) {
  const days = buildSpine(products, now);
  const figures = spineFigures(products, now);
  const groups = ledgerGroups(products, now, pick);
  const jobs = taskMap(tasks);
  const tallest = days.reduce((most, day) => Math.max(most, day.count), 0);
  const picked = pick === null ? null : (days[pick] ?? null);

  return (
    <section className="card spine-card" aria-label="The shelf, day by day">
      <p className="spine__figures">
        <span>
          <b>{figures.today}</b> today
        </span>
        {figures.past > 0 ? (
          <span>
            <b>{figures.past}</b> past date
          </span>
        ) : null}
        <span>
          <b>{figures.low}</b> low
        </span>
        <span>
          <b>{figures.lines}</b> lines
        </span>
      </p>

      <div className="spine" role="group" aria-label="Next 14 days">
        {days.map((day) => {
          const height =
            tallest === 0 || day.count === 0
              ? 0
              : Math.max(6, Math.round((day.count / tallest) * 100));
          const classes = ["spine__col"];
          if (day.offset === 0) classes.push("spine__col--today");
          if (day.count === 0) classes.push("spine__col--empty");
          return (
            <button
              key={day.date}
              type="button"
              className={classes.join(" ")}
              aria-pressed={pick === day.offset}
              aria-label={`${weekdayOf(day)} ${day.title}, ${lineCount(day.count)}`}
              onClick={() => onPick(pick === day.offset ? null : day.offset)}
            >
              <span className="spine__plot">
                <span
                  className="spine__bar"
                  data-tone={day.tone}
                  style={{ height: `${String(height)}%` }}
                />
              </span>
              <span className="spine__count">{day.count}</span>
              <span className="spine__day">{day.dayOfMonth}</span>
            </button>
          );
        })}
      </div>

      {showStrip && products.length > 0 ? (
        <FreshnessBar products={products} now={now} />
      ) : null}

      <div className="ledger">
        <div className="ledger__bar">
          <p className="ledger__pick">
            {picked ? (
              <>
                Showing <b>{picked.title}</b> ·{" "}
                <button
                  type="button"
                  className="link"
                  onClick={() => onPick(null)}
                >
                  Every day
                </button>
              </>
            ) : (
              <>Every line, soonest date first.</>
            )}
          </p>
          <button type="button" className="link" onClick={onSeeAll}>
            See all
          </button>
        </div>

        {products.length === 0 ? (
          <p className="empty">
            The shelf is empty. Open Add and put your first line on it.
          </p>
        ) : groups.length === 0 ? (
          <p className="empty">
            Nothing expires on this day. Pick another column, or show every day.
          </p>
        ) : (
          <div className="ledger__groups">
            {groups.map((group, index) => (
              <div className="ledger__group" key={group.id}>
                <p className="ledger__head">
                  <b>{group.title}</b>{" "}
                  <span>{lineCount(group.lines.length)}</span>
                </p>
                <div className="table-wrap table-wrap--stack">
                  <table>
                    {index === 0 ? (
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Units</th>
                          <th>Use by date</th>
                          <th>Date</th>
                          <th>Job</th>
                        </tr>
                      </thead>
                    ) : null}
                    <tbody>
                      {group.lines.map((product) => {
                        const task = jobs.get(product.id) ?? null;
                        return (
                          <ProductRow
                            key={product.id}
                            product={product}
                            now={now}
                            currency={currency}
                            canEdit={canEdit}
                            canDelete={false}
                            markdown={
                              markdowns.find(
                                (entry) => entry.productId === product.id,
                              ) ?? null
                            }
                            mode="today"
                            task={task}
                            ticked={task ? doneIds.includes(task.id) : false}
                            onTick={onTick}
                            onAct={onAct}
                            onCount={onCount}
                          />
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
