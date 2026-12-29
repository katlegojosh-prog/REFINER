import type { Tip } from "../content/tips";

type Props = {
  tip: Tip;
  onAction: (tip: Tip) => void;
  onDismiss: (tip: Tip) => void;
};

/** One card, no more. Dismissing it puts it away for good. */
export function TipCard({ tip, onAction, onDismiss }: Props) {
  return (
    <section className="card tip" aria-label="Tip">
      <header className="card__head">
        <h2>Tip</h2>
        <button
          type="button"
          className="link"
          onClick={() => onDismiss(tip)}
          aria-label="Dismiss this tip for good"
        >
          Dismiss
        </button>
      </header>
      <p className="tip__text">{tip.text}</p>
      <button
        type="button"
        className="btn btn--ghost btn--small"
        onClick={() => onAction(tip)}
      >
        {tip.actionLabel}
      </button>
    </section>
  );
}
