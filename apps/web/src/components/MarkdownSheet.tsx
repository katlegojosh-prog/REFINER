import { useState } from "react";

import type { Product } from "../data/types";
import { formatMoney } from "../lib/format";
import {
  MARKDOWN_STEPS,
  belowCostWarning,
  parsePrice,
  suggestedPrice,
} from "../money/markdown";
import { Sheet } from "./Sheet";

type Props = {
  product: Product;
  currency: string;
  /** A Staff member sees the price but cannot change it. */
  priceLocked?: boolean;
  busy: boolean;
  onSave: (newSell: number) => void;
  /** Saves, then shows the shelf tag for this line. */
  onPrint: (newSell: number) => void;
  onClose: () => void;
};

/**
 * The markdown sheet. The person may take 25%, 50%, or type a price; the new
 * price is shown large with the old one struck through, and a price under cost
 * is said plainly, not blocked.
 */
export function MarkdownSheet({
  product,
  currency,
  priceLocked = false,
  busy,
  onSave,
  onPrint,
  onClose,
}: Props) {
  const suggestion = suggestedPrice(product.sell, MARKDOWN_STEPS[0]);
  const [text, setText] = useState(suggestion.toFixed(2));
  const parsed = parsePrice(text);
  const warning = parsed === null ? null : belowCostWarning(parsed, product.buy);

  if (priceLocked) {
    return (
      <Sheet
        title="Mark this line down"
        subtitle={`${product.name} · ${String(product.qty)} in stock`}
        onClose={onClose}
      >
        <div className="sheet__body">
          <div className="pricecard">
            <p className="pricecard__old">Shelf price now</p>
            <p className="pricecard__new">
              {formatMoney(product.sell, currency)}
            </p>
          </div>
          <p className="note">
            Only the owner or a manager can change this.
          </p>
          <div className="form__actions">
            <button className="btn btn--ghost" type="button" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      title="Mark this line down"
      subtitle={`${product.name} · ${String(product.qty)} in stock`}
      onClose={onClose}
    >
      <form
        className="sheet__body"
        onSubmit={(event) => {
          event.preventDefault();
          if (parsed === null || busy) return;
          onSave(parsed);
        }}
      >
        <div className="pricecard">
          <p className="pricecard__old">
            was <s>{formatMoney(product.sell, currency)}</s>
            <span className="muted small"> · now</span>
          </p>
          <p className="pricecard__new">
            {parsed === null ? "—" : formatMoney(parsed, currency)}
          </p>
          <p className="muted small">
            Suggested at {String(MARKDOWN_STEPS[0])}% off:{" "}
            {formatMoney(suggestion, currency)}
          </p>
        </div>

        <div className="chips">
          {MARKDOWN_STEPS.map((step) => (
            <button
              key={step}
              type="button"
              className={
                parsed === suggestedPrice(product.sell, step)
                  ? "chip is-on"
                  : "chip"
              }
              onClick={() => setText(suggestedPrice(product.sell, step).toFixed(2))}
            >
              {String(step)}% off
            </button>
          ))}
        </div>

        <label className="field">
          <span>New price</span>
          <input
            inputMode="decimal"
            value={text}
            aria-label="New price"
            onChange={(event) => setText(event.target.value)}
          />
          {parsed === null ? (
            <small className="field__hint">Type a price, for example 16.49.</small>
          ) : null}
        </label>

        {warning ? <p className="alert alert--warn">{warning}</p> : null}

        <p className="note">
          The line keeps its expiry date, so the colour on the shelf still warns
          you. Saving changes the sell price on every screen.
        </p>

        <div className="form__actions">
          <button
            className="btn btn--primary"
            type="submit"
            disabled={parsed === null || busy}
          >
            Save new price
          </button>
          <button
            className="btn btn--ghost"
            type="button"
            disabled={parsed === null || busy}
            onClick={() => {
              if (parsed !== null) onPrint(parsed);
            }}
          >
            Print tag
          </button>
        </div>
      </form>
    </Sheet>
  );
}
