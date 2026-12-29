import { useState, type FormEvent } from "react";

import { APP_NAME } from "../settings/settings";

type Props = {
  /** The email of the person already signed in. */
  email: string;
  /** Checks the password with the sign-in service. */
  check: (password: string) => Promise<"ok" | "wrong" | "failed">;
  onOpen: () => void;
  onSignOut: () => void;
  /** Three wrong tries end the session. */
  onTooMany: () => void;
};

const WRONG = "That password is not right. Try again.";
const MAX_TRIES = 3;

/**
 * The phone lock. It covers the whole screen, so no shop data and no tab sits
 * behind it. Only the password opens it.
 */
export function LockScreen({ email, check, onOpen, onSignOut, onTooMany }: Props) {
  const [password, setPassword] = useState("");
  const [tries, setTries] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    const result = await check(password);
    setBusy(false);

    if (result === "ok") {
      setPassword("");
      onOpen();
      return;
    }

    if (result === "failed") {
      setError("The sign-in service could not be reached. Try again.");
      return;
    }

    const next = tries + 1;
    setTries(next);
    setPassword("");
    if (next >= MAX_TRIES) {
      onTooMany();
      return;
    }
    setError(WRONG);
  }

  return (
    <div className="lock" role="dialog" aria-modal="true" aria-label="Locked">
      <div className="auth__card">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            M
          </span>
          <div>
            <h1>{APP_NAME}</h1>
            <p>{email}</p>
          </div>
        </div>

        <p className="lock__ask">Enter your password to open the shop</p>

        <form className="stack" onSubmit={submit}>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              autoComplete="current-password"
              required
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
            />
          </label>

          {error ? (
            <p className="alert alert--error" role="alert">
              {error}
            </p>
          ) : null}

          <button className="btn btn--primary" type="submit" disabled={busy}>
            {busy ? "Opening…" : "Open"}
          </button>
        </form>

        <button className="link" type="button" onClick={onSignOut}>
          Sign out instead
        </button>
      </div>
    </div>
  );
}
