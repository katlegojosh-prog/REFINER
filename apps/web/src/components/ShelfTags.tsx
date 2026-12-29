import type { MarkdownRecord, Product } from "../data/types";
import { markdownTag, tagSheets, type TagLine } from "../money/tag";

export type Tag = { product: Product; markdown: MarkdownRecord };

type Props = {
  tags: Tag[];
  shopName: string;
  currency: string;
  onBack: () => void;
};

/**
 * The print page for marked-down lines: white paper, black text, six tags on
 * an A4 sheet, two across and three down. More than six tags start another
 * sheet. The browser prints it; no service and no new library.
 */
export function ShelfTags({ tags, shopName, currency, onBack }: Props) {
  const lines: TagLine[] = tags.map(({ product, markdown }) =>
    markdownTag(product, markdown, shopName, currency),
  );
  const sheets = tagSheets(lines);
  const total = lines.length;

  return (
    <div className="stack tags-view">
      <section className="card no-print">
        <header className="card__head">
          <h2>Shelf tags</h2>
          <span className="muted small">
            {total === 1 ? "1 tag" : `${String(total)} tags`} · 6 to a sheet, 2
            across
          </span>
        </header>
        <p className="note">
          The page is black on white. Choose A4 and turn off headers and footers
          for a clean sheet.
        </p>
        <div className="form__actions">
          <button
            className="btn btn--primary"
            type="button"
            onClick={() => window.print()}
          >
            Print
          </button>
          <button className="btn btn--ghost" type="button" onClick={onBack}>
            Back
          </button>
        </div>
      </section>

      <div className="tag-scroll">
        {sheets.map((sheet, index) => (
          <div
            className="tag-sheet"
            key={sheet[0]?.id ?? index}
            aria-label={`Tag sheet ${String(index + 1)}`}
          >
            {sheet.map((tag) => (
              <article className="shelf-tag" key={tag.id}>
                <span className="shelf-tag__shop">{tag.shopName}</span>
                <span className="shelf-tag__name">{tag.name}</span>
                <span className="shelf-tag__size">{tag.size}</span>
                <s className="shelf-tag__old">{tag.oldPrice}</s>
                <span className="shelf-tag__new">{tag.newPrice}</span>
                <span className="shelf-tag__date">{tag.from}</span>
                <span className="shelf-tag__foot">{tag.footer}</span>
              </article>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
