import { useState, type FormEvent } from "react";

type Props = {
  label: string;
  onSave: (name: string) => void;
  onSkip: () => void;
};

/**
 * One small question after the shop name: who is at the till? The answer goes
 * on every check and count this phone writes. Skip is allowed, and the sign-in
 * label stands in for the name.
 */
export function NameSetup({ label, onSave, onSkip }: Props) {
  const [name, setName] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(name.trim());
  }

  return (
    <div className="setup">
      <div className="card setup__card">
        <header className="card__head">
          <h2>What is your name?</h2>
          <span className="muted small">{label}</span>
        </header>
        <p className="note">
          Your name shows on every check and count you save on this phone.
        </p>

        <form className="stack" onSubmit={submit}>
          <label className="field">
            <span>Your name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Katlego"
              maxLength={40}
              autoFocus
            />
          </label>

          <button className="btn btn--primary" type="submit">
            Save name
          </button>
        </form>

        <button className="link" type="button" onClick={onSkip}>
          Skip
        </button>
      </div>
    </div>
  );
}
