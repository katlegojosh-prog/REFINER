import { daysUntil, money, summarise } from "@refiner/contract";

import type { Product } from "../data/types";
import { describeExpiry, shortDate } from "../lib/format";

type Props = { products: Product[]; now: Date };

export function Dashboard({ products, now }: Props) {
  const summary = summarise(products, now);

  const attention = products
    .map((product) => ({ product, days: daysUntil(product.expiry, now) }))
    .filter(
      (entry): entry is { product: Product; days: number } =>
        entry.days !== null && entry.days <= 7,
    )
    .sort(
      (a, b) =>
        a.days - b.days || a.product.name.localeCompare(b.product.name),
    )
    .slice(0, 8);

  return (
    <div className="stack">
      <section className="stats" aria-label="Store summary">
        <article className="stat stat--danger">
          <span className="stat__label">Expired</span>
          <b>{summary.expired}</b>
          <small>{money(summary.expiredValue)} at cost</small>
        </article>
        <article className="stat stat--warn">
          <span className="stat__label">Due in 2 days</span>
          <b>{summary.urgent}</b>
          <small>Act today</small>
        </article>
        <article className="stat stat--dark">
          <span className="stat__label">Stock lines</span>
          <b>{summary.lines}</b>
          <small>{summary.units} units</small>
        </article>
        <article className="stat">
          <span className="stat__label">Low stock</span>
          <b>{summary.lowStock}</b>
          <small>2 units or fewer</small>
        </article>
      </section>

      <section className="card">
        <header className="card__head">
          <h2>Needs attention</h2>
          <span className="muted">next 7 days</span>
        </header>

        {attention.length === 0 ? (
          <p className="empty">
            Nothing expires within a week. Good shelf.
          </p>
        ) : (
          <ul className="attention">
            {attention.map(({ product }) => {
              const badge = describeExpiry(product.expiry, now);
              return (
                <li key={product.id}>
                  <div>
                    <strong>{product.name}</strong>
                    <small>
                      {product.qty} × {product.size || "unit"} ·{" "}
                      {shortDate(product.expiry)}
                    </small>
                  </div>
                  <span className={`pill pill--${badge.tone}`}>{badge.label}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <header className="card__head">
          <h2>Value at cost</h2>
          <span className="muted">money on the shelf</span>
        </header>
        <div className="money-row">
          <div>
            <span className="stat__label">Already expired</span>
            <b>{money(summary.expiredValue)}</b>
          </div>
          <div>
            <span className="stat__label">At risk this week</span>
            <b>{money(summary.atRiskValue)}</b>
          </div>
          <div>
            <span className="stat__label">Shelf value</span>
            <b>
              {money(
                products.reduce(
                  (total, product) => total + product.sell * product.qty,
                  0,
                ),
              )}
            </b>
          </div>
        </div>
      </section>
    </div>
  );
}
