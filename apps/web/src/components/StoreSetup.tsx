import { useState, type FormEvent } from "react";

type Props = {
  label: string;
  onCreate: (name: string) => Promise<void>;
  busy?: boolean;
  error?: string | null;
};

/**
 * First run. Creating a store is the only thing that has to happen before the
 * app is usable, and the creator becomes the owner by construction — there is
 * no "join as admin" step to get wrong.
 */
export function StoreSetup({ label, onCreate, busy, error }: Props) {
  const [name, setName] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    await onCreate(name.trim());
  }

  return (
    <div className="setup">
      <div className="card setup__card">
        <header className="card__head">
          <h2>Create your store</h2>
          <span className="muted small">{label}</span>
        </header>
        <p className="note">
          You become the owner of this store — full access to the shelf, the
          report and the team. Ownership lives on the store itself, so it cannot
          be granted, lost or faked by a membership record.
        </p>

        <form className="stack" onSubmit={submit}>
          <label className="field">
            <span>Store name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Sediba Express"
              maxLength={80}
              autoFocus
            />
          </label>

          {error ? <p className="alert alert--error">{error}</p> : null}

          <button className="btn btn--primary" type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create store and become owner"}
          </button>
        </form>
      </div>
    </div>
  );
}
