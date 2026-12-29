import { useEffect, useRef, useState, type FormEvent } from "react";

import {
  NO_PROFILE_LINE,
  resumeSession,
  sendResetMail,
  signInWithEmail,
} from "../lib/auth";
import { DEMO_SESSION, type Session } from "../lib/session";
import { supabaseConfigured } from "../lib/supabase";
import { APP_NAME } from "../settings/settings";

/**
 * The demo button. The published build sets VITE_SHOW_DEMO=off, so the live
 * address has no demo. A development build keeps it.
 */
export const SHOW_DEMO = import.meta.env.VITE_SHOW_DEMO !== "off";

type Props = {
  onSession: (session: Session) => void;
  /** One plain line, e.g. after too many tries on the lock screen. */
  notice?: string | null;
};

export function AuthScreen({ onSession, notice = null }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(supabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  /** The one line after "Forgot my password?". */
  const [resetLine, setResetLine] = useState<string | null>(null);

  // The parent may re-render on its clock, but the session check runs once.
  const sessionRef = useRef(onSession);
  sessionRef.current = onSession;

  useEffect(() => {
    if (!supabaseConfigured) return;

    let active = true;
    resumeSession()
      .then((result) => {
        if (!active) return;
        if (result?.kind === "ok") {
          sessionRef.current(result.session);
          return;
        }
        if (result?.kind === "no-profile") setError(NO_PROFILE_LINE);
        setChecking(false);
      })
      .catch(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, []);

  /** Send the reset mail to the email already typed in the field. */
  async function forgot() {
    setError(null);
    setResetLine(null);
    const clean = email.trim();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError("Type your email first.");
      return;
    }

    try {
      await sendResetMail(clean);
    } catch (caught) {
      // The same line follows either way: it never says who has an account.
      console.warn("[refiner]", caught);
    }
    setResetLine(
      "If that email is in the shop, a reset mail is on its way. Check the Spam folder too.",
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const result = await signInWithEmail(email, password);
    if (result.kind === "ok") {
      // The app takes over this screen.
      sessionRef.current(result.session);
      return;
    }
    setError(result.kind === "no-profile" ? NO_PROFILE_LINE : result.message);
    setBusy(false);
  }

  if (checking) {
    return (
      <main className="auth">
        <div className="auth__card">
          <div className="brand">
            <span className="brand__mark" aria-hidden="true">
              M
            </span>
            <div>
              <h1>{APP_NAME}</h1>
              <p>Stock and use by dates</p>
            </div>
          </div>
          <p className="note">Checking your sign-in…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="auth">
      <div className="auth__card">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            M
          </span>
          <div>
            <h1>{APP_NAME}</h1>
            <p>Stock and use by dates</p>
          </div>
        </div>

        {notice ? <p className="alert alert--error">{notice}</p> : null}

        {supabaseConfigured ? (
          <form onSubmit={submit} className="stack">
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="manager@sediba.store"
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
              />
            </label>

            <button
              className="link"
              type="button"
              onClick={() => void forgot()}
            >
              Forgot my password?
            </button>

            {error ? <p className="alert alert--error">{error}</p> : null}
            {resetLine ? <p className="alert alert--ok">{resetLine}</p> : null}

            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        ) : (
          <div className="stack">
            <p className="note">
              Sign-in is not set up in this build. Set{" "}
              <code>VITE_SUPABASE_URL</code> and{" "}
              <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in{" "}
              <code>apps/web/.env.local</code> to use a real shop account.
            </p>
            {error ? <p className="alert alert--error">{error}</p> : null}
          </div>
        )}

        {SHOW_DEMO ? (
          <div className="stack auth__demo">
            <p className="note">
              <b>Demo, no sign-in.</b> It shows the app on this phone only.
              Anyone holding the phone can change the shop, so do not use it for
              a real shop.
            </p>
            <button
              className="btn btn--ghost"
              type="button"
              onClick={() => onSession(DEMO_SESSION)}
            >
              Open local demo
            </button>
          </div>
        ) : null}
      </div>
      <p className="auth__foot">
        Sign-in is checked by the shop's account service. The publishable key in
        this app cannot read every shop on its own.
      </p>
    </main>
  );
}
