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
    "Qty",
    "Buy",
    "Sell",
    "Expiry",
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

export function downloadCsv(products: readonly Product[], now: Date): void {
  const csv = toCsv(products, now);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `sediba-stock-${now.toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}
