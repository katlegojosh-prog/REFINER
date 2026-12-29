import { statusFor } from "@refiner/contract";

import type { Product } from "../data/types";

function cell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** One row per shelf line, with the derived status so Excel tells the story. */
export function toCsv(products: readonly Product[], now: Date): string {
  const header = [
    "Barcode",
    "Name",
    "Size",
    "Units",
    "Cost price",
    "Shelf price",
    "Use by date",
    "Status",
    "Note",
  ];

  const rows = products.map((product) => [
    product.barcode,
    product.name,
    product.size,
    product.qty,
    product.buy,
    product.sell,
    product.expiry,
    statusFor(product.expiry, now),
    product.note,
  ]);

  return [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}

/**
 * `SEDIBA SPAR EXPRESS` -> `sediba-spar-express-2026-12-03.csv`.
 * An empty store name falls back to `stock`, so the file always has a name.
 */
export function csvFileName(storeName: string, now: Date): string {
  const slug = storeName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || "stock"}-${now.toISOString().slice(0, 10)}.csv`;
}

export function downloadCsv(
  products: readonly Product[],
  now: Date,
  storeName: string,
): void {
  const csv = toCsv(products, now);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = csvFileName(storeName, now);
  anchor.click();
  URL.revokeObjectURL(url);
}
