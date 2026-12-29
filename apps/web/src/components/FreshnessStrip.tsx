import type { Product } from "../data/types";
import { dateRule } from "../lib/rules";

type Props = { products: Product[]; now: Date };

function counts(products: readonly Product[], now: Date) {
  let red = 0;
  let amber = 0;
  let green = 0;

  for (const product of products) {
    const { state } = dateRule(product.expiry, now);
    if (
      state === "missing" ||
      state === "expired" ||
      state === "today" ||
      state === "tomorrow"
    ) {
      red += 1;
    } else if (state === "soon") {
      amber += 1;
    } else {
      green += 1;
    }
  }

  return { red, amber, green, total: products.length };
}

/**
 * One bar, three colours, three counts. The colours are the same variables the
 * stock row dot and the Today figures use, so the shelf reads at a glance.
 * It sits inside the Today status strip; it is not a card of its own.
 */
export function FreshnessBar({ products, now }: Props) {
  const { red, amber, green, total } = counts(products, now);

  return (
    <div className="strip">
      <div
        className="strip__bar"
        role="img"
        aria-label={`${red} to act on now, ${amber} due this week, ${green} fine`}
      >
        {red > 0 ? (
          <span className="strip__seg strip__seg--danger" style={{ flexGrow: red }} />
        ) : null}
        {amber > 0 ? (
          <span className="strip__seg strip__seg--warn" style={{ flexGrow: amber }} />
        ) : null}
        {green > 0 ? (
          <span className="strip__seg strip__seg--ok" style={{ flexGrow: green }} />
        ) : null}
      </div>
      <div className="strip__legend">
        <span className="strip__key">
          <span className="dot dot--danger" /> Now or tomorrow <b>{red}</b>
        </span>
        <span className="strip__key">
          <span className="dot dot--warn" /> This week <b>{amber}</b>
        </span>
        <span className="strip__key">
          <span className="dot dot--ok" /> Fine <b>{green}</b>
        </span>
        <span className="strip__key">
          <b>{total}</b> lines
        </span>
      </div>
    </div>
  );
}
