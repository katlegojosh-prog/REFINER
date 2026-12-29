import { personLine } from "../lib/person";

type Props = {
  message: string;
  /** The person who made the change, and their sign-in label. */
  by: string;
  login: string;
  onUndo: () => void;
  onClose: () => void;
};

/**
 * The bar that replaces "Are you sure?" for five seconds. A plain button, not
 * a blocking box, so the next job can start while it is up.
 */
export function UndoBar({ message, by, login, onUndo, onClose }: Props) {
  return (
    <div className="undobar" role="status">
      <div className="undobar__text">
        <span>{message}</span>
        <small className="undobar__by">{personLine(by, login)}</small>
      </div>
      <button className="btn btn--small undobar__undo" type="button" onClick={onUndo}>
        Undo
      </button>
      <button
        type="button"
        className="icon-btn undobar__close"
        onClick={onClose}
        aria-label="Close"
      >
        ✕
      </button>
    </div>
  );
}
