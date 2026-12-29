import { useState, type FormEvent } from "react";

import { changePassword } from "../lib/password";

type Props = {
  /** Called once the new password is saved. */
  onDone?: () => void;
};

/** The small form for a new password: type it once, then again. */
export function NewPasswordForm({ onDone }: Props) {
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setOk(null);

    if (next !== again) {
      setError("The two passwords are not the same.");
      return;
    }
    if (next.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }

    setBusy(true);
    try {
      await changePassword(next);
      setNext("");
      setAgain("");
      setOk("Your password is changed.");
      onDone?.();
    } catch (caught) {
      console.warn("[refiner]", caught);
      setError("The password could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="rows" onSubmit={submit}>
      <div className="row">
        <label className="field grow">
          <span>New password</span>
          <input
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
          />
        </label>
        <label className="field grow">
          <span>Type it again</span>
          <input
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={(event) => setAgain(event.target.value)}
          />
        </label>
      </div>

      {error ? <p className="alert alert--error">{error}</p> : null}
      {ok ? <p className="alert alert--ok">{ok}</p> : null}

      <button className="btn btn--primary" type="submit" disabled={busy}>
        {busy ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
