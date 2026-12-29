import { useState } from "react";

import type { Product, WasteReason } from "../data/types";
import { formatMoney } from "../lib/format";
import { WASTE_REASONS, wasteValue } from "../money/waste";
import { Sheet } from "./Sheet";

type Props = {
  product: Product;
  currency: string;
  busy: boolean;
  onConfirm: (quantity: number, reason: WasteReason, note: string) => void;
  onClose: () => void;
};

/**
 * "Pull" opens this. The reason is a decision the person must make, so nothing
 * is preselected; the money is shown before the button, and it says which price
 * the money came from.
 */
export function WriteOffSheet({
  product,
  currency,
  busy,
  onConfirm,
  onClose,
}: Props) {
  const [reason, setReason] = useState<WasteReason | null>(null);
  const [note, setNote] = useState("");
  const [quantity, setQuantity] = useState(String(product.qty));

  const parsed = Number(quantity);
  const validQuantity =
    Number.isFinite(parsed) && parsed >= 1 && parsed <= product.qty
      ? Math.floor(parsed)
      : null;
  const priced = wasteValue(product, validQuantity ?? 0);
  const needsNote = WASTE_REASONS.find((entry) => entry.id === reason)?.needsNote;
  const missingNote = Boolean(needsNote) && note.trim().length === 0;
  const ready = reason !== null && validQuantity !== null && !missingNote;

  return (
    <Sheet
      title="Pull this line"
      subtitle={`${product.name} · ${String(product.qty)} in stock`}
      onClose={onClose}
    >
      <form
        className="sheet__body"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready || !reason || validQuantity === null) return;
          onConfirm(validQuantity, reason, note);
        }}
      >
        <fieldset className="field">
          <legend>Reason</legend>
          <div className="chips">
            {WASTE_REASONS.map((option) => (
              <label
                key={option.id}
                className={reason === option.id ? "chip is-on" : "chip"}
              >
                <input
                  type="radio"
                  name="waste-reason"
                  value={option.id}
                  checked={reason === option.id}
                  onChange={() => setReason(option.id)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {needsNote ? (
          <label className="field">
            <span>What happened</span>
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={200}
              placeholder="Short note"
              aria-label="Note"
            />
            {missingNote ? (
              <small className="field__hint">Say what happened for Other.</small>
            ) : null}
          </label>
        ) : null}

        <label className="field">
          <span>Units to pull</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={product.qty}
            value={quantity}
            aria-label="Units to pull"
            onChange={(event) => setQuantity(event.target.value)}
          />
          <small className="field__hint">
            This line has {String(product.qty)} units.
            {validQuantity === null ? " Pull between 1 and that number." : ""}
          </small>
        </label>

        <div className={priced.basis === "sell" ? "costbox costbox--sell" : "costbox"}>
          <span className="costbox__label">What it cost</span>
          <b>{formatMoney(priced.value, currency)}</b>
          <small>
            {priced.basis === "cost"
              ? `${formatMoney(priced.unit, currency)} cost price × ${String(validQuantity ?? 0)}`
              : `at sell price · ${formatMoney(priced.unit, currency)} × ${String(validQuantity ?? 0)}`}
          </small>
          {priced.basis === "sell" ? (
            <small>This line has no cost price, so the sell price stands in.</small>
          ) : null}
        </div>

        <div className="form__actions">
          <button className="btn btn--primary" type="submit" disabled={!ready || busy}>
            {validQuantity === null
              ? "Pull"
              : `Pull ${String(validQuantity)} · ${formatMoney(priced.value, currency)}`}
          </button>
          <button className="btn btn--ghost" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Sheet>
  );
}
