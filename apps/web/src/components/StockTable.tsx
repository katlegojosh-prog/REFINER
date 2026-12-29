import { useEffect, useMemo, useState } from "react";
import { isInAttentionWindow, isLowStock, shelfPolicy } from "@refiner/contract";

import type { MarkdownRecord, Product } from "../data/types";
import { isDateMissing } from "../lib/dates";
import { usageFor } from "../lib/order";
import { dateRule } from "../lib/rules";
import type { CountSave } from "../lib/saves";
import { ProductRow } from "./ProductRow";

type Props = {
  products: Product[];
  now: Date;
  currency: string;
  canEdit: boolean;
  canDelete: boolean;
  markdowns: MarkdownRecord[];
  /** The count saves on this phone, read for the order hint. */
  saves: CountSave[];
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
  onPull: (product: Product) => void;
  onMarkdown: (product: Product) => void;
  /** A tap on the row opens the quick count panel. */
  onCount: (product: Product) => void;
  /** Opens the print view for every marked-down line. */
  onTags: () => void;
  /** A filter chosen elsewhere (Today's "See all"), stamped so a repeat works. */
  preset?: { filter: Filter; at: number } | null;
};

type Filter = "all" | "expired" | "urgent" | "soon" | "low" | "nodate";
type Sort = "expiry" | "qty" | "name";

export function StockTable({
  products,
  now,
  currency,
  canEdit,
  canDelete,
  markdowns,
  saves,
  onEdit,
  onDelete,
  onPull,
  onMarkdown,
  onCount,
  onTags,
  preset,
}: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>(preset?.filter ?? "all");
  const [sort, setSort] = useState<Sort>("expiry");

  // Today's "See all" opens the list already filtered to what needs work.
  useEffect(() => {
    if (preset) setFilter(preset.filter);
  }, [preset]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();

    const filtered = products.filter((product) => {
      if (needle) {
        const haystack = `${product.name} ${product.barcode} ${product.size}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }

      const rule = dateRule(product.expiry, now);
      switch (filter) {
        case "expired":
          return rule.state === "expired";
        case "urgent":
          return (
            rule.days !== null &&
            rule.days >= 0 &&
            rule.days <= shelfPolicy.urgentDays
          );
        case "soon":
          return rule.days !== null && isInAttentionWindow(rule.days);
        case "low":
          return isLowStock(product.qty);
        case "nodate":
          return rule.state === "missing";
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

  const needDate = products.filter((product) =>
    isDateMissing(product.expiry),
  ).length;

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
            <option value="urgent">≤ {shelfPolicy.urgentDays} days</option>
            <option value="soon">≤ {shelfPolicy.soonDays} days</option>
            <option value="low">Low stock</option>
            <option value="nodate">Date missing</option>
          </select>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
            aria-label="Sort stock"
          >
            <option value="expiry">Use by date first</option>
            <option value="qty">Fewest units</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        <div className="controls__foot">
          {needDate > 0 ? (
            <button
              type="button"
              className="dateneed"
              onClick={() => setFilter("nodate")}
            >
              {needDate} {needDate === 1 ? "row needs" : "rows need"} a date.
            </button>
          ) : null}
          <p className="muted small">
            {visible.length} of {products.length} lines shown
            {markdowns.length > 0
              ? ` · ${String(markdowns.length)} marked down`
              : ""}
          </p>
          {markdowns.length > 0 ? (
            <button type="button" className="btn btn--small btn--ghost" onClick={onTags}>
              Tags
            </button>
          ) : null}
        </div>
      </section>

      <section className="card card--flush">
        {visible.length === 0 ? (
          <p className="empty">
            {products.length === 0
              ? "The shelf is empty. Open Add and put your first line on it."
              : "No lines match this view. Clear the search, or pick All lines."}
          </p>
        ) : (
          <div
            className="table-wrap table-wrap--stack stock-scroll"
            tabIndex={0}
            role="region"
            aria-label="Stock list, scrollable"
          >
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Units</th>
                  <th>Use by date</th>
                  <th>Date</th>
                  {canEdit || canDelete ? <th aria-label="Actions" /> : null}
                </tr>
              </thead>
              <tbody>
                {visible.map((product) => (
                  <ProductRow
                    key={product.id}
                    product={product}
                    now={now}
                    currency={currency}
                    canEdit={canEdit}
                    canDelete={canDelete}
                    markdown={
                      markdowns.find(
                        (entry) => entry.productId === product.id,
                      ) ?? null
                    }
                    usage={
                      isLowStock(product.qty)
                        ? usageFor(saves, product.id, now)
                        : null
                    }
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onPull={onPull}
                    onMarkdown={onMarkdown}
                    onCount={onCount}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
