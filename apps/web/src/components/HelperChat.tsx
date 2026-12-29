import { useState, type FormEvent } from "react";

import { askHelper } from "../lib/helper";
import { Sheet } from "./Sheet";

type Props = {
  onClose: () => void;
  onOpenLearn: () => void;
};

/**
 * The free helper chat. One question, one answer, a Send and a Clear. The
 * helper sees the typed question and nothing else; the line under it says so in
 * plain words, and the failure line offers the lessons instead.
 */
export function HelperChat({ onClose, onOpenLearn }: Props) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = question.trim();
    if (!typed || busy) return;

    setBusy(true);
    setFailed(false);
    setAnswer(null);
    try {
      setAnswer(await askHelper(typed));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function clear() {
    setQuestion("");
    setAnswer(null);
    setFailed(false);
  }

  return (
    <Sheet title="Ask the helper" onClose={onClose}>
      <form className="sheet__body helper-chat" onSubmit={(event) => void send(event)}>
        <label className="field">
          <span>Your question</span>
          <textarea
            rows={3}
            value={question}
            maxLength={500}
            aria-label="Your question"
            placeholder="For example: how do I mark a line down?"
            onChange={(event) => setQuestion(event.target.value)}
          />
        </label>

        <div className="form__actions">
          <button
            className="btn btn--primary"
            type="submit"
            disabled={busy || question.trim().length === 0}
          >
            Send
          </button>
          <button
            className="btn btn--ghost"
            type="button"
            onClick={clear}
            disabled={busy}
          >
            Clear
          </button>
        </div>

        {busy ? (
          <p className="helper-chat__wait" aria-live="polite">
            Waiting for the free helper…
          </p>
        ) : null}

        {answer ? (
          <div className="helper-chat__answer" aria-live="polite">
            {answer}
          </div>
        ) : null}

        {failed ? (
          <div className="helper-chat__fail" role="alert">
            <p>The free helper did not answer. Try again, or open a lesson.</p>
            <button className="btn btn--ghost" type="button" onClick={onOpenLearn}>
              Open a lesson
            </button>
          </div>
        ) : null}

        <p className="helper-chat__note">
          Free helper. Answers can be wrong. Check before you act.
        </p>
      </form>
    </Sheet>
  );
}
