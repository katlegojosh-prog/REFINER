import { isLowStock } from "@refiner/contract";

import { hasNoPrice } from "../data/cloudProducts";
import type { MarkdownRecord, Product } from "../data/types";
import { isDateMissing } from "../lib/dates";
import { formatMoney, shortDate } from "../lib/format";
import { usageLine, type Usage } from "../lib/order";
import { dateRule } from "../lib/rules";
import type { TodayTask } from "../today/tasks";

/**
 * One line on the shelf. The stock list and the Today ledger both draw this
 * row, so the wording "Units", "Use by date" and the date words stay the same
 * on both screens and only have to be changed here.
 */

type Props = {
  product: Product;
  now: Date;
  currency: string;
  canEdit: boolean;
  canDelete: boolean;
  markdown: MarkdownRecord | null;
  /** The last cell: the stock list's buttons, or today's one job. */
  mode?: "stock" | "today";
  onEdit?: (product: Product) => void;
  onDelete?: (product: Product) => void;
  onPull?: (product: Product) => void;
  onMarkdown?: (product: Product) => void;
  onCount?: (product: Product) => void;
  /** Today only: the job this line has, if any. */
  task?: TodayTask | null;
  ticked?: boolean;
  onTick?: (task: TodayTask) => void;
  onAct?: (task: TodayTask) => void;
  /** Today only: the order hint, when the phone has enough counts. */
  usage?: Usage | null;
};

/**
 * A line may carry a small photo. It is optional data on the product, so it is
 * read defensively and simply not drawn when it is absent.
 */
function photoOf(product: Product): string | null {
  const value = (product as Product & { photo?: unknown }).photo;
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function ProductRow({
  product,
  now,
  currency,
  canEdit,
  canDelete,
  markdown,
  mode = "stock",
  onEdit,
  onDelete,
  onPull,
  onMarkdown,
  onCount,
  task = null,
  ticked = false,
  onTick,
  onAct,
  usage = null,
}: Props) {
  const badge = dateRule(product.expiry, now);
  const photo = photoOf(product);
  const classes = [canEdit ? "row-tap" : "", ticked ? "is-done" : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <tr
      className={classes || undefined}
      onClick={canEdit ? () => onCount?.(product) : undefined}
    >
      <td>
        {photo ? <img className="row-photo" src={photo} alt="" /> : null}
        {canEdit ? (
          <button
            type="button"
            className="row-open"
            onClick={() => onCount?.(product)}
          >
            {product.name}
          </button>
        ) : (
          <strong>{product.name}</strong>
        )}
        <small>
          {[product.barcode, product.size].filter(Boolean).join(" · ")}
          {markdown ? (
            <>
              {" · "}
              <span className="price-now">
                {formatMoney(markdown.newSell, currency)}
              </span>{" "}
              <s className="price-was">
                {formatMoney(markdown.oldSell, currency)}
              </s>
            </>
          ) : hasNoPrice(product) ? null : (
            <>
              {" · "}
              {formatMoney(product.sell, currency)}
            </>
          )}
        </small>
        {product.note ? <em className="note-line">{product.note}</em> : null}
        {usage && usage.enough ? (
          <small className="use-line use-line--row">{usageLine(usage)}</small>
        ) : null}
      </td>
      <td data-label="Units">
        <span className={isLowStock(product.qty) ? "qty qty--low" : "qty"}>
          {product.qty}
        </span>
      </td>
      <td data-label="Use by date">
        <span className="nowrap">
          {product.expiry ? shortDate(product.expiry) : "—"}
        </span>
      </td>
      <td data-label="Date">
        <span className="nowrap">
          <span className={`dot dot--${badge.tone}`} />{" "}
          <span className={`pill pill--${badge.tone}`}>{badge.label}</span>{" "}
          {isDateMissing(product.expiry) ? (
            <button
              type="button"
              className="link"
              onClick={(event) => {
                event.stopPropagation();
                onCount?.(product);
              }}
            >
              Check
            </button>
          ) : null}
        </span>
      </td>

      {mode === "today" ? (
        <td className="ledger-job">
          {task ? (
            <div className="ledger-job__row">
              <label className="ledger-job__tick">
                <input
                  type="checkbox"
                  checked={ticked}
                  onChange={() => onTick?.(task)}
                  aria-label={`Done: ${task.title}`}
                />
                <span className="ledger-job__box" aria-hidden="true">
                  ✓
                </span>
              </label>
              {canEdit && onAct ? (
                <button
                  type="button"
                  className="icon-btn"
                  onClick={(event) => {
                    event.stopPropagation();
                    onAct(task);
                  }}
                >
                  {task.action}
                </button>
              ) : null}
            </div>
          ) : null}
        </td>
      ) : (
        <td onClick={(event) => event.stopPropagation()}>
          <div className="row-actions">
            {canEdit ? (
              <button
                type="button"
                className="icon-btn"
                onClick={() => onCount?.(product)}
                aria-label={`Quick quantity ${product.name}`}
              >
                Count
              </button>
            ) : null}
            {canEdit ? (
              <button
                type="button"
                className="icon-btn"
                onClick={() => onPull?.(product)}
                aria-label={`Pull ${product.name}`}
              >
                Pull
              </button>
            ) : null}
            {canEdit ? (
              <button
                type="button"
                className="icon-btn"
                onClick={() => onMarkdown?.(product)}
                aria-label={`Mark down ${product.name}`}
              >
                Mark down
              </button>
            ) : null}
            {canEdit ? (
              <button
                type="button"
                className="icon-btn"
                onClick={() => onEdit?.(product)}
                aria-label={`Edit ${product.name}`}
              >
                Edit
              </button>
            ) : null}
            {canDelete ? (
              <button
                type="button"
                className="icon-btn icon-btn--danger"
                onClick={() => onDelete?.(product)}
                aria-label={`Delete ${product.name}`}
              >
                Delete
              </button>
            ) : null}
          </div>
        </td>
      )}
    </tr>
  );
}
