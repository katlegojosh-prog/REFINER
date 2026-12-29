import { useState } from "react";

import type { MarkdownRecord, Product } from "../data/types";
import { countFromText, stepCount } from "../lib/count";
import { friendlyError } from "../lib/errors";
import {
  DATE_CHOICES,
  chipFor,
  expiryForChip,
  isDateMissing,
} from "../lib/dates";
import { formatMoney, shortDate } from "../lib/format";
import { NEED_COUNTS, usageLine, type Usage } from "../lib/order";
import { TAG_FOOTER, savingText } from "../money/tag";
import { Sheet } from "./Sheet";

type Props = {
  product: Product;
  now: Date;
  currency: string;
  /** The saved markdown for this line, when it is marked down. */
  markdown: MarkdownRecord | null;
  /** What the count history says about use, from this phone. */
  usage: Usage;
  busy: boolean;
  onSave: (count: number, expiry: string) => Promise<void>;
  /** Open the print view with this line's tag. */
  onPrintTag: () => void;
  onClose: () => void;
};

/**
 * Quick count: a tap on a stock row opens this. The number is big, the two
 * buttons are big, and a tap changes the number at once. A typed number is
 * there for a big change.
 *
 * The date is set here too, with two taps at most. "Not sure" writes no date at
 * all, so an unknown date can never turn into a red warning.
 */
export function CountSheet({
  product,
  now,
  currency,
  markdown,
  usage,
  busy,
  onSave,
  onPrintTag,
  onClose,
}: Props) {
  const [text, setText] = useState(String(product.qty));
  const [expiry, setExpiry] = useState(product.expiry);
  const [error, setError] = useState<string | null>(null);
  const count = countFromText(text);
  const chip = chipFor(expiry, now);
  const changed = count !== product.qty || expiry !== product.expiry;
  const saving = markdown
    ? savingText(markdown.oldSell, markdown.newSell, currency)
    : null;

  async function save() {
    setError(null);
    try {
      await onSave(count, expiry);
    } catch (caught) {
      setError(friendlyError(caught));
    }
  }

  return (
    <Sheet
      title="Change the units"
      subtitle={`${product.name} · ${product.size}`}
      onClose={onClose}
    >
      <div className="sheet__body">
        {markdown ? (
          <section className="tag-preview" aria-label="Shelf tag">
            <p className="tag-preview__name">{product.name}</p>
            <div className="tag-preview__prices">
              <s className="tag-preview__old">
                {formatMoney(markdown.oldSell, currency)}
              </s>
              <b className="tag-preview__new">
                {formatMoney(markdown.newSell, currency)}
              </b>
            </div>
            {saving ? <p className="tag-preview__save">{saving}</p> : null}
            <p className="tag-preview__from">
              From {shortDate(markdown.at.slice(0, 10))}
            </p>
            <p className="tag-preview__foot">{TAG_FOOTER}</p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={onPrintTag}
            >
              Print tag
            </button>
          </section>
        ) : null}

        <p className="muted small">Change the units on the shelf.</p>

        <div className="countbox">
          <button
            type="button"
            className="countbox__btn"
            onClick={() => setText(String(stepCount(count, -1)))}
            disabled={count === 0}
            aria-label="One less"
          >
            −
          </button>
          <p className="countbox__num" aria-live="polite">
            {count}
          </p>
          <button
            type="button"
            className="countbox__btn"
            onClick={() => setText(String(stepCount(count, 1)))}
            disabled={count === 999}
            aria-label="One more"
          >
            +
          </button>
        </div>

        <label className="field">
          <span>Units on the shelf</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={999}
            step={1}
            value={text}
            aria-label="Units on the shelf"
            onChange={(event) => setText(event.target.value)}
            onBlur={() => setText(String(count))}
          />
          <small className="field__hint">Type a number for a big change.</small>
        </label>

        <p className="use-line">
          {usage.enough ? usageLine(usage) : NEED_COUNTS}
        </p>

        <fieldset className="field">
          <legend>Use by date</legend>
          <div className="chips">
            {DATE_CHOICES.map((choice) => (
              <button
                key={choice.id}
                type="button"
                className={chip === choice.id ? "chip is-on" : "chip"}
                aria-pressed={chip === choice.id}
                onClick={() => setExpiry(expiryForChip(choice.id, now))}
              >
                {choice.label}
              </button>
            ))}
          </div>
          <p className={isDateMissing(expiry) ? "dateline is-missing" : "dateline"}>
            {isDateMissing(expiry)
              ? "Date missing"
              : `Use by ${shortDate(expiry)}`}
          </p>
          <p className="field__hint">Use the date on the case.</p>
          {!isDateMissing(expiry) ? (
            <button
              type="button"
              className="link"
              onClick={() => setExpiry("")}
            >
              The date is wrong
            </button>
          ) : null}
        </fieldset>

        {error ? (
          <p className="alert alert--error" role="alert">
            {error}
          </p>
        ) : null}

        <button
          type="button"
          className="btn btn--primary"
          onClick={() => void save()}
          disabled={busy || !changed}
        >
          Save count
        </button>
      </div>
    </Sheet>
  );
}
