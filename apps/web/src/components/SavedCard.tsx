import { formatMoney } from "../lib/format";
import type { SavedFigure } from "../lib/rules";

type Props = {
  figure: SavedFigure;
  currency: string;
};

/**
 * One money number for the week, built only from saved counts and markdowns.
 * With too little data it says so plainly and shows no figure.
 */
export function SavedCard({ figure, currency }: Props) {
  return (
    <section className="card savedcard" aria-label="Saved this week">
      <header className="card__head">
        <h2>Saved this week</h2>
      </header>

      {figure.enough ? (
        <>
          <p className="savedcard__num">{formatMoney(figure.value, currency)}</p>
          <p className="note">
            From {figure.counts} counts and {figure.markdowns} marked-down lines
            this week.
          </p>
        </>
      ) : (
        <p className="alert alert--soft">
          Not enough data yet. Do {figure.stillNeeded} more{" "}
          {figure.stillNeeded === 1 ? "count" : "counts"}.
        </p>
      )}
    </section>
  );
}
