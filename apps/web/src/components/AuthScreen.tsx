import { useEffect, useState, type FormEvent } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
} from "firebase/auth";

import { firebaseConfigured, getFirebase, useEmulators } from "../lib/firebase";
import type { Session } from "../App";

type Props = { onSession: (session: Session) => void };

function friendlyAuthError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/invalid-email":
      return "That email address does not look right.";
    case "auth/missing-password":
      return "Enter a password.";
    case "auth/weak-password":
      return "Use at least six characters.";
    case "auth/email-already-in-use":
      return "That email already has an account — sign in instead.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Email or password is incorrect.";
    case "auth/operation-not-allowed":
      return "Email/password sign-in is not enabled on this Firebase project.";
    case "auth/network-request-failed":
      return "Could not reach Firebase. Check the connection, or start the emulators.";
    default:
      return error instanceof Error ? error.message : "Sign-in failed.";
  }
}

export function AuthScreen({ onSession }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseConfigured) return;

    let cancelled = false;
    const { auth } = getFirebase();
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (cancelled || !user) return;
      onSession({
        uid: user.uid,
        label: user.email ?? "signed-in user",
        mode: "firestore",
      });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [onSession]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { auth } = getFirebase();
      if (creating) {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      // onAuthStateChanged hands the session to the app.
    } catch (caught) {
      setError(friendlyAuthError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth__card">
        <div className="brand">
          <span className="brand__mark">S</span>
          <div>
            <h1>SEDIBA SPAR EXPRESS</h1>
            <p>Stock &amp; expiry control</p>
          </div>
        </div>

        {firebaseConfigured ? (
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
                autoComplete={creating ? "new-password" : "current-password"}
                required
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
              />
            </label>

            {error ? <p className="alert alert--error">{error}</p> : null}

            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? "Working…" : creating ? "Create account" : "Sign in"}
            </button>
            <button
              className="link"
              type="button"
              onClick={() => {
                setCreating((value) => !value);
                setError(null);
              }}
            >
              {creating
                ? "I already have an account"
                : "Create an account for this store"}
            </button>
            {useEmulators ? (
              <p className="note">Using the local emulator suite.</p>
            ) : null}
          </form>
        ) : (
          <div className="stack">
            <p className="note">
              No Firebase project is configured, so this build cannot sign in.
              Set <code>VITE_FIREBASE_API_KEY</code>,{" "}
              <code>VITE_FIREBASE_PROJECT_ID</code> and{" "}
              <code>VITE_FIREBASE_APP_ID</code> in{" "}
              <code>apps/web/.env.local</code> to use a real project.
            </p>
            <p className="note">
              The demo below writes the same generation-3 documents to
              localStorage. It is for looking at the app, not for running a
              store.
            </p>
          </div>
        )}

        <button
          className="btn btn--ghost"
          type="button"
          onClick={() =>
            onSession({ uid: "local_demo", label: "Local demo", mode: "local" })
          }
        >
          Open local demo
        </button>
      </div>
      <p className="auth__foot">
        Every document carries <code>schemaVersion</code>. Reads are upcast to
        the current generation before they reach the screen.
      </p>
    </main>
  );
}
