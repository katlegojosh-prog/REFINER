import { useState, type FormEvent } from "react";

import {
  CODE_FAILED_LINE,
  CODE_WRONG_SIGN_IN,
  checkSignInCode,
  cleanCode,
} from "../lib/mfa";
import { APP_NAME } from "../settings/settings";

type Props = {
  /** The email of the person who just signed in with the password. */
  email: string;
  /** True while the app asks the sign-in service if a code is needed. */
  checking: boolean;
  /** The code was right: the shop opens. */
  onOpen: () => void;
  onSignOut: () => void;
};

/**
 * The second lock. It stands between the password and the shop, so no shop
 * data and no tab shows behind it.
 */
export function CodeGateScreen({ email, checking, onOpen, onSignOut }: Props) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    const result = await checkSignInCode(code);
    setBusy(false);

    if (result === "ok") {
      setCode("");
      onOpen();
      return;
    }

    setCode("");
    setError(result === "wrong" ? CODE_WRONG_SIGN_IN : CODE_FAILED_LINE);
  }

  return (
    <div
      className="lock"
      role="dialog"
      aria-modal="true"
      aria-label="Phone code"
    >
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

        {checking ? (
          <p className="note">Checking your sign-in…</p>
        ) : (
          <>
            <p className="lock__ask">
              Enter the 6-digit code from your phone app
            </p>

            <form className="stack" onSubmit={submit}>
              <label className="field">
                <span>6-digit code</span>
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  autoFocus
                  value={code}
                  onChange={(event) => setCode(cleanCode(event.target.value))}
                  placeholder="123456"
                />
              </label>

              {error ? (
                <p className="alert alert--error" role="alert">
                  {error}
                </p>
              ) : null}

              <button className="btn btn--primary" type="submit" disabled={busy}>
                {busy ? "Checking…" : "Open"}
              </button>
            </form>

            <button className="link" type="button" onClick={onSignOut}>
              Sign out instead
            </button>
          </>
        )}
      </div>
    </div>
  );
}
