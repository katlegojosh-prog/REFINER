import { useMemo } from "react";

import type { Product } from "../data/types";
import {
  NEED_COUNTS,
  orderByThursday,
  orderLines,
} from "../lib/order";
import type { CountSave } from "../lib/saves";

type Props = {
  products: Product[];
  saves: CountSave[];
  now: Date;
  shopName: string;
  onBack: () => void;
};

/**
 * A plain list of what to buy. It reads only the count saves on this phone,
 * and it prints with the app's own print view: black on white, no service.
 */
export function OrderList({ products, saves, now, shopName, onBack }: Props) {
  const lines = useMemo(
    () => orderLines(products, saves, now),
    [products, saves, now],
  );
  const urgent = orderByThursday(lines);

  return (
    <div className="stack order-view">
      <div className="order-view__bar no-print">
        <button type="button" className="link" onClick={onBack}>
          ← Back to report
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => window.print()}
        >
          Print order list
        </button>
      </div>

      <section className="card order-sheet">
        <header className="card__head">
          <h2>Order list</h2>
          <span className="muted small">{shopName}</span>
        </header>

        {urgent ? (
          <p className="order-when">
            <b>Order by Thursday</b>
          </p>
        ) : null}

        {lines.length === 0 ? (
          <p className="empty">Nothing to order now.</p>
        ) : (
          <div className="table-wrap table-wrap--stack">
            <table className="order-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Size</th>
                  <th>Now</th>
                  <th>Use a day</th>
                  <th>Buy for 7 days</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.id}>
                    <th scope="row">{line.name}</th>
                    <td>{line.size || "—"}</td>
                    <td className="order-table__num" data-label="Now">
                      {line.qty}
                    </td>
                    {line.usage.enough ? (
                      <>
                        <td className="order-table__num" data-label="Use a day">
                          {line.usage.perDay}
                        </td>
                        <td className="order-table__num" data-label="Buy for 7 days">
                          {line.usage.buy7}
                        </td>
                      </>
                    ) : (
                      <td colSpan={2}>{NEED_COUNTS}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="order-foot muted small">
          Use is the drop in the count over 7 days. Buy is 7 days of use.
        </p>
      </section>
    </div>
  );
}
