import type { MarkdownRecord, Product } from "../data/types";
import { formatMoney, shortDate } from "../lib/format";

/** Six tags on one A4 sheet: two across, three down. */
export const TAGS_PER_SHEET = 6;

/** The one footer line, on screen and on paper. */
export const TAG_FOOTER = "Near its date. Please use first.";

export type TagLine = {
  /** The product id, so two tags cannot share a key. */
  id: string;
  shopName: string;
  name: string;
  size: string;
  oldPrice: string;
  newPrice: string;
  /** "From 11 Dec": the day the markdown starts. */
  from: string;
  footer: string;
  /** "Save R5.00" only when the saving is a whole amount, else null. */
  saving: string | null;
};

/**
 * "Save R5.00" only when the cut is whole money. A cut of R5.50 says nothing:
 * a shop must never show a saving that is rounded to look better than it is.
 */
export function savingText(
  oldSell: number,
  newSell: number,
  currency: string,
): string | null {
  const cents = Math.round((oldSell - newSell) * 100);
  if (cents <= 0 || cents % 100 !== 0) return null;
  return `Save ${formatMoney(cents / 100, currency)}`;
}

/** One tag, built from the saved product and its markdown record. */
export function markdownTag(
  product: Product,
  markdown: MarkdownRecord,
  shopName: string,
  currency: string,
): TagLine {
  return {
    id: product.id,
    shopName,
    name: product.name,
    size: product.size,
    oldPrice: formatMoney(markdown.oldSell, currency),
    newPrice: formatMoney(markdown.newSell, currency),
    from: `From ${shortDate(markdown.at.slice(0, 10))}`,
    footer: TAG_FOOTER,
    saving: savingText(markdown.oldSell, markdown.newSell, currency),
  };
}

/** Cut the tags into sheets. Seven tags make two sheets: six and one. */
export function tagSheets(
  tags: readonly TagLine[],
  perSheet: number = TAGS_PER_SHEET,
): TagLine[][] {
  const size = Math.max(1, Math.floor(perSheet));
  const sheets: TagLine[][] = [];
  for (let start = 0; start < tags.length; start += size) {
    sheets.push(tags.slice(start, start + size));
  }
  return sheets;
}
