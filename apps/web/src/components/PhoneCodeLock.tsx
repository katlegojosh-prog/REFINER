import { useEffect, useState, type FormEvent } from "react";

import {
  CODE_FAILED_LINE,
  CODE_WRONG_SET_UP,
  cleanCode,
  finishPhoneCode,
  hasPhoneCode,
  removePhoneCode,
  startPhoneCode,
  type PhoneCodeSetUp,
} from "../lib/mfa";

/**
 * The "Phone code lock" row in Settings. Off means only the password is asked;
 * on means a 6-digit code from a phone app comes after the password.
 */
export function PhoneCodeLock() {
  const [on, setOn] = useState<boolean | null>(null);
  const [setUp, setSetUp] = useState<PhoneCodeSetUp | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // Ask the sign-in service once, so the row says what is set up now.
  useEffect(() => {
    let active = true;
    hasPhoneCode()
      .then((found) => {
        if (active) setOn(found);
      })
      .catch(() => {
        if (active) setOn(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function begin() {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      setSetUp(await startPhoneCode());
      setCode("");
    } catch (caught) {
      console.warn("[refiner]", caught);
      setError(CODE_FAILED_LINE);
    } finally {
      setBusy(false);
    }
  }

  async function turnOn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!setUp || busy) return;
    setBusy(true);
    setError(null);

    const result = await finishPhoneCode(setUp.factorId, code);
    setBusy(false);

    if (result === "ok") {
      setSetUp(null);
      setCode("");
      setOn(true);
      setDone("Phone code lock is on.");
      return;
    }
    setCode("");
    setError(result === "wrong" ? CODE_WRONG_SET_UP : CODE_FAILED_LINE);
  }

  async function remove() {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await removePhoneCode();
      setSetUp(null);
      setOn(false);
      setDone("Phone code lock is off.");
    } catch (caught) {
      console.warn("[refiner]", caught);
      setError(CODE_FAILED_LINE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rows">
      <div className="row">
        <div className="row__label">
          <b>Phone code lock</b>
          <small>
            {on === null
              ? "Checking…"
              : on
                ? "On. A code is asked at sign-in."
                : "Add a 6-digit code from your phone app"}
          </small>
        </div>
        {on === null ? null : on ? (
          <button
            className="btn btn--ghost btn--small"
            type="button"
            disabled={busy}
            onClick={() => void remove()}
          >
            Remove code
          </button>
        ) : (
          <button
            className="btn btn--ghost btn--small"
            type="button"
            disabled={busy}
            onClick={() => void begin()}
          >
            Set up code
          </button>
        )}
      </div>

      {setUp ? (
        <div className="phone-code stack">
          <p className="note">
            Put this in your phone app. It works with Google Authenticator,
            Authy and Microsoft Authenticator.
          </p>
          <img
            className="phone-code__qr"
            alt="QR code for the phone code lock"
            src={`data:image/svg+xml;utf-8,${setUp.qrCode}`}
          />
          <p className="note">
            Cannot scan? Type this key in the app:
            <br />
            <b className="phone-code__secret">{setUp.secret}</b>
          </p>

          <form className="stack" onSubmit={turnOn}>
            <label className="field">
              <span>6-digit code</span>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={code}
                onChange={(event) => setCode(cleanCode(event.target.value))}
                placeholder="123456"
              />
            </label>
            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? "Turning on…" : "Turn on"}
            </button>
          </form>
        </div>
      ) : null}

      {error ? (
        <p className="alert alert--error" role="alert">
          {error}
        </p>
      ) : null}
      {done ? <p className="alert alert--ok">{done}</p> : null}
    </div>
  );
}
