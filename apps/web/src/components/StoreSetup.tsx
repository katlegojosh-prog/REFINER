import { useState, type FormEvent } from "react";

type Props = {
  label: string;
  onCreate: (name: string, currency: string) => Promise<void>;
  busy?: boolean;
  error?: string | null;
};

const MONEY = ["ZAR", "USD", "GBP", "EUR", "NGN", "KES", "INR", "AUD"];

/**
 * First run: the shop's name and its money, then straight to Add.
 *
 * Two fields and one button — three taps to the screen that takes the first
 * line. The creator becomes the owner by construction, so there is no "join as
 * admin" step to get wrong.
 */
export function StoreSetup({ label, onCreate, busy, error }: Props) {
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("ZAR");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    await onCreate(name.trim(), currency);
  }

  return (
    <div className="setup">
      <div className="card setup__card">
        <header className="card__head">
          <h2>Name your shop</h2>
          <span className="muted small">{label}</span>
        </header>
        <p className="note">
          Two answers, then you are on the screen that takes your first line. You
          become the owner of this shop.
        </p>

        <form className="stack" onSubmit={submit}>
          <label className="field">
            <span>Shop name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Sediba Express"
              maxLength={80}
              autoFocus
            />
          </label>

          <label className="field">
            <span>Money</span>
            <select
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
            >
              {MONEY.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>

          {error ? <p className="alert alert--error">{error}</p> : null}

          <button
            className="btn btn--primary"
            type="submit"
            disabled={busy || !name.trim()}
          >
            {busy ? "Creating…" : "Create shop and add a line"}
          </button>
        </form>
      </div>
    </div>
  );
}
