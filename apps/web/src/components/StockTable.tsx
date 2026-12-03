import { useMemo, useState } from "react";
import { daysUntil, money } from "@refiner/contract";

import type { Product } from "../data/types";
import { describeExpiry, shortDate } from "../lib/format";

type Props = {
  products: Product[];
  now: Date;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
};

type Filter = "all" | "expired" | "urgent" | "soon" | "low";
type Sort = "expiry" | "qty" | "name";

export function StockTable({ products, now, canEdit, canDelete, onEdit, onDelete }: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("expiry");

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();

    const filtered = products.filter((product) => {
      if (needle) {
        const haystack = `${product.name} ${product.barcode} ${product.size}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      const days = daysUntil(product.expiry, now);
      switch (filter) {
        case "expired":
          return days !== null && days < 0;
        case "urgent":
          return days !== null && days >= 0 && days <= 2;
        case "soon":
          return days !== null && days >= 0 && days <= 7;
        case "low":
          return product.qty <= 2;
        case "all":
          return true;
      }
    });

    return filtered.sort((a, b) => {
      if (sort === "qty") return a.qty - b.qty;
      if (sort === "name") return a.name.localeCompare(b.name);
      return a.expiry.localeCompare(b.expiry) || a.name.localeCompare(b.name);
    });
  }, [products, search, filter, sort, now]);

  return (
    <div className="stack">
      <section className="card card--tight">
        <div className="controls">
          <input
            className="grow"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, barcode or size"
            aria-label="Search stock"
          />
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value as Filter)}
            aria-label="Filter stock"
          >
            <option value="all">All lines</option>
            <option value="expired">Expired</option>
            <option value="urgent">≤ 2 days</option>
            <option value="soon">≤ 7 days</option>
            <option value="low">Low stock</option>
          </select>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
            aria-label="Sort stock"
          >
            <option value="expiry">Soonest expiry</option>
            <option value="qty">Lowest quantity</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        <p className="muted small">
          {visible.length} of {products.length} lines shown
        </p>
      </section>

      <section className="card card--flush">
        {visible.length === 0 ? (
          <p className="empty">No lines match this view.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Expiry</th>
                  <th>Status</th>
                  {canEdit || canDelete ? <th aria-label="Actions" /> : null}
                </tr>
              </thead>
              <tbody>
                {visible.map((product) => {
                  const badge = describeExpiry(product.expiry, now);
                  return (
                    <tr key={product.id}>
                      <td>
                        <strong>{product.name}</strong>
                        <small>
                          {[product.barcode, product.size, money(product.sell)]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                        {product.note ? (
                          <em className="note-line">{product.note}</em>
                        ) : null}
                      </td>
                      <td>
                        <span
                          className={
                            product.qty <= 2 ? "qty qty--low" : "qty"
                          }
                        >
                          {product.qty}
                        </span>
                      </td>
                      <td>
                        <span className="nowrap">
                          {shortDate(product.expiry)}
                        </span>
                      </td>
                      <td>
                        <span className={`pill pill--${badge.tone}`}>
                          {badge.label}
                        </span>
                      </td>
                      {canEdit || canDelete ? (
                        <td>
                          <div className="row-actions">
                            {canEdit ? (
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => onEdit(product)}
                                aria-label={`Edit ${product.name}`}
                              >
                                Edit
                              </button>
                            ) : null}
                            {canDelete ? (
                              <button
                                type="button"
                                className="icon-btn icon-btn--danger"
                                onClick={() => onDelete(product)}
                                aria-label={`Delete ${product.name}`}
                              >
                                Delete
                              </button>
                            ) : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
